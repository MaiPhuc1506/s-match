import { Test } from '@nestjs/testing';
import { ValidationPipe, INestApplication } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { replayPlayerSkill } from '../src/players/skill-progression.persistence';
import { capturedTestMail } from './smtp-test-transport';

// Explicit isolated clone only; retain all fixtures, never delete shared data.
(process.env.RUN_SKILL_ACCEPTANCE === '1' ? describe : describe.skip)('Skill progression isolated PostgreSQL acceptance', () => {
  let app: INestApplication, db: PrismaService, fixtureCourtId: number;
  const ids: number[] = [], tokens: string[] = [], matches: number[] = [], bookings: number[] = [];
  const tag = `skill-acceptance-${Date.now()}`;
  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== '/smatch_acceptance_isolated_20261204') throw new Error('Isolated acceptance database required');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init(); db = module.get(PrismaService);
    for (let i = 0; i < 3; i++) {
      const email = `${tag}-${i}@example.test`, password = randomBytes(24).toString('hex');
      const reg = await request(app.getHttpServer()).post('/auth/register').send({ email, password, fullName: `${tag} ${i}` }).expect(201);
      ids.push(reg.body.data.id);
      const code = capturedTestMail(email, 'S-Match email verification').text.match(/code is (\d{6})/)?.[1];
      expect(code).toBeDefined();
      await request(app.getHttpServer()).post('/auth/email-verification/verify').send({ email, code }).expect(201);
      const login = await request(app.getHttpServer()).post('/auth/login').send({ email, password }).expect(201);
      tokens.push(login.body.accessToken);
    }
    const facility = await db.facility.findFirstOrThrow();
    fixtureCourtId = (await db.court.create({ data: { facilityId: facility.id, name: tag } })).id;
  }, 30000);
  afterAll(async () => {
    const path = '/tmp/smatch-acceptance-20261204/isolated-skill-fixtures.json';
    const old = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
    writeFileSync(path, JSON.stringify([...(Array.isArray(old) ? old : [old]), { database: 'smatch_acceptance_isolated_20261204', tag, users: ids, matches, bookings, courts: [fixtureCourtId], retained: true }]), { mode: 0o600 });
    await app?.close();
  });
  it('quiz → out-of-order peer feedback → threshold → deterministic persisted progression', async () => {
    const api = () => request(app.getHttpServer());
    await api().post('/players/skill-assessment/initial').auth(tokens[0], { type: 'bearer' }).send({ answers: [2,2,2,2,2,2] }).expect(201);
    const current = () => db.playerProfile.findUniqueOrThrow({ where: { userId: ids[0] }, include: { skill: true } });
    expect((await current()).skill?.smash).toBe(3);
    const court = await db.court.findUniqueOrThrow({ where: { id: fixtureCourtId } });
    for (let i = 0; i < 3; i++) {
      const start = new Date(Date.now() - (3-i)*86400000); start.setUTCSeconds(0,0);
      const end = new Date(start.getTime()+3600000), host = ids[1+i%2];
      const b = await db.booking.create({ data: { userId: host, courtId: court.id, startTime: start, endTime: end, totalPrice: 100000, status: 'CONFIRMED' } }); bookings.push(b.id);
      const m = await db.match.create({ data: { title: tag, location: 'Isolated synthetic integration fixture', hostId: host, bookingId: b.id, startTime: start, endTime: end, status: 'COMPLETED', privacy: 'OPEN', mode: 'SINGLES', maxPlayers: 2, minSkillLevel: 1, maxSkillLevel: 5, participants: { create: [{ userId: host, role: 'HOST', status: 'ACCEPTED' }, { userId: ids[0], role: 'MEMBER', status: 'ACCEPTED' }] } } }); matches.push(m.id);
    }
    for (const [n,i] of [2,0,1].entries()) {
      await api().post('/ratings').auth(tokens[1+i%2], { type: 'bearer' }).send({ matchId: matches[i], ratedUserId: ids[0], score: 4, skillRatings: { smash: 5, defense: 5, netPlay: 5, stamina: 5, footwork: 5, serve: null }, comment: 'Isolated QA progression evidence' }).expect(201);
      const skill = (await current()).skill!;
      expect(skill.smash).toBeCloseTo(n < 2 ? 3 : 3.1, 10);
      expect(skill.serve).toBe(3);
    }
    const first = (await current()).skill!;
    expect(first.initialSource).toBe('INITIAL_ESTIMATE');
    for (const axis of ['smash','defense','netPlay','stamina','footwork'] as const) expect(first[axis]).toBeCloseTo(3.1, 10);
    await db.$transaction(tx => replayPlayerSkill(tx, ids[0]));
    const replayed = (await current()).skill!;
    expect(replayed.smash).toBe(first.smash);
    expect(replayed.progressHistory).toEqual(first.progressHistory);
    const history = replayed.progressHistory as any;
    expect(history.version).toBe(1);
    expect(history.axes.smash.steps[2]).toMatchObject({ matchCount: 3, reviewerCount: 2 });
    expect(history.axes.serve.steps).toEqual([]);
    await api().post('/ratings').auth(tokens[1], { type: 'bearer' }).send({ matchId: matches[0], ratedUserId: ids[0], score: 5 }).expect(409);
    await api().post('/ratings').auth(tokens[0], { type: 'bearer' }).send({ matchId: matches[0], ratedUserId: ids[0], score: 4 }).expect(400);
    await api().post('/ratings').auth(tokens[2], { type: 'bearer' }).send({ matchId: matches[0], ratedUserId: ids[0], score: 4 }).expect(403);
    await api().post('/players/skill-assessment/initial').auth(tokens[0], { type: 'bearer' }).send({ answers: [4,4,4,4,4,4] }).expect(409);
    const profile = await api().get('/players/profile/me').auth(tokens[0], { type: 'bearer' }).expect(200);
    expect(profile.body.playerProfile.skill.smash).toBeCloseTo(3.1, 10);
    expect(await db.playerRating.count({ where: { ratedUserId: ids[0] } })).toBe(3);
    expect(await db.booking.count({ where: { id: { in: bookings }, status: 'CONFIRMED' } })).toBe(3);
  }, 30000);
  it('direct invitations preserve consent, decline/accept persistence, capacity locks', async () => {
    const api = () => request(app.getHttpServer());
    const source = await db.playerProfile.findUniqueOrThrow({ where: { userId: 3 } });
    for (const id of ids.slice(0,2)) {
      await db.playerProfile.upsert({ where: { userId: id }, create: { userId: id, latitude: source.latitude, longitude: source.longitude, locationSharingEnabled: id !== ids[0] }, update: { latitude: source.latitude, longitude: source.longitude, locationSharingEnabled: id !== ids[0] } });
      await db.availability.create({ data: { userId: id, dayOfWeek: 6, startTime: '18:00', endTime: '20:00' } });
    }
    const court = await db.court.findUniqueOrThrow({ where: { id: fixtureCourtId } });
    const create = async (offset: number, status: 'OPEN' | 'COMPLETED') => {
      const start = new Date(Date.now()+offset), end = new Date(start.getTime()+3600000);
      const b = await db.booking.create({ data: { userId: ids[1], courtId: court.id, startTime: start, endTime: end, totalPrice: 100000, status: 'CONFIRMED' } }); bookings.push(b.id);
      const m = await db.match.create({ data: { title: tag, hostId: ids[1], bookingId: b.id, startTime: start, endTime: end, privacy: 'OPEN', status, mode: 'SINGLES', maxPlayers: 2, minSkillLevel: 1, maxSkillLevel: 5, participants: { create: [{ userId: ids[1], role: 'HOST', status: 'ACCEPTED' }, ...(status === 'COMPLETED' ? [{ userId: ids[0], role: 'MEMBER' as const, status: 'ACCEPTED' as const }] : [])] } } }); matches.push(m.id); return m;
    };
    const open = await create(86400000,'OPEN');
    const invite = () => api().post(`/matches/${open.id}/invite`).auth(tokens[1], { type: 'bearer' }).send({ targetUserId: ids[0] });
    await invite().expect(403);
    await db.playerProfile.update({ where: { userId: ids[0] }, data: { locationSharingEnabled: true } });
    await api().post(`/matches/${open.id}/invite`).auth(tokens[2], { type: 'bearer' }).send({ targetUserId: ids[0] }).expect(403);
    await invite().expect(201); await invite().expect(409);
    const notifications = await api().get('/matches/notifications').auth(tokens[0], { type: 'bearer' }).expect(200);
    expect(notifications.body.some((n: any) => n.matchId === open.id && n.kind === 'INVITATION')).toBe(true);
    await api().patch(`/matches/${open.id}/invitations/reject`).auth(tokens[0], { type: 'bearer' }).send({}).expect(200);
    expect((await db.matchParticipant.findUniqueOrThrow({ where: { matchId_userId: { matchId: open.id, userId: ids[0] } } })).status).toBe('REJECTED');
    await invite().expect(201);
    const accept = () => api().patch(`/matches/${open.id}/invitations/accept`).auth(tokens[0], { type: 'bearer' }).send({});
    const concurrent = await Promise.all([accept(),accept()]);
    expect(concurrent.map(r => r.status).sort()).toEqual([200,400]);
    expect(await db.matchParticipant.count({ where: { matchId: open.id, status: 'ACCEPTED' } })).toBe(2);
    expect((await db.match.findUniqueOrThrow({ where: { id: open.id } })).status).toBe('FULL');
    await api().post(`/open-matches/${open.id}/join`).auth(tokens[2], { type: 'bearer' }).send({}).expect(400);
  }, 30000);
  it('reciprocal feedback persists once per direction in isolated PostgreSQL', async () => {
    const api = () => request(app.getHttpServer());
    // Progression uses days -3, -2 and -1 on this court; keep this scenario
    // separate without relaxing the database booking exclusion constraint.
    const start = new Date(Date.now()-4*86400000), end = new Date(start.getTime()+3600000);
    const b = await db.booking.create({ data: { userId: ids[1], courtId: fixtureCourtId, startTime: start, endTime: end, totalPrice: 100000, status: 'CONFIRMED' } }); bookings.push(b.id);
    const completed = await db.match.create({ data: { title: tag, hostId: ids[1], bookingId: b.id, startTime: start, endTime: end, privacy: 'OPEN', status: 'COMPLETED', maxPlayers: 2, participants: { create: [{ userId: ids[1], role: 'HOST', status: 'ACCEPTED' }, { userId: ids[0], role: 'MEMBER', status: 'ACCEPTED' }] } } }); matches.push(completed.id);
    for (const [rater,target] of [[0,1],[1,0]]) {
      await api().post('/ratings').auth(tokens[rater], { type: 'bearer' }).send({ matchId: completed.id, ratedUserId: ids[target], score: 4, comment: 'Isolated QA reciprocal feedback' }).expect(201);
    }
    expect(await db.playerRating.count({ where: { matchId: completed.id } })).toBe(2);
    for (const id of ids.slice(0,2)) expect(await db.playerRating.count({ where: { matchId: completed.id, ratedUserId: id } })).toBe(1);
    expect((await db.match.findUniqueOrThrow({ where: { id: completed.id } })).status).toBe('COMPLETED');
  }, 30000);
});
