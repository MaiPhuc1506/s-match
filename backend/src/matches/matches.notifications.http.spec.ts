import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { AuthTokensService } from '../auth/auth-tokens.service';
import { AUTH_JWT_CONFIG, AuthJwtConfig } from '../auth/jwt.config';
import { Role } from '../auth/roles.enum';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { MatchesModule } from './matches.module';
import { makeMatchSecurityFixture } from '../../test/helpers/matches-security.fixture';

describe('Match Notifications HTTP (TC #1, #4, #5, #6, #7)', () => {
  let app: INestApplication;
  let tokens: AuthTokensService;
  let fixture: ReturnType<typeof makeMatchSecurityFixture>;
  const prisma = makeMatchSecurityFixture().prisma;
  const config: AuthJwtConfig = {
    accessSecret: randomBytes(32).toString('hex'),
    refreshSecret: randomBytes(32).toString('hex'),
    issuer: 'match-notif-test',
    accessAudience: 'match-api',
    refreshAudience: 'match-refresh',
  };
  const sessions = new Map<string, any>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, MatchesModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AUTH_JWT_CONFIG)
      .useValue(config)
      .compile();
    tokens = module.get(AuthTokensService);
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    fixture = makeMatchSecurityFixture(new Date(Date.now() + 7 * 86400000));
    Object.assign(prisma, fixture.prisma);
    sessions.clear();
    prisma.refreshSession.findUnique.mockImplementation(async ({ where }: any) => sessions.get(where.id) ?? null);
  });

  async function access(id: number, role = Role.PLAYER) {
    const sid = randomUUID();
    const expiresAt = new Date(Date.now() + 60_000);
    sessions.set(sid, {
      userId: id,
      revokedAt: null,
      expiresAt,
      user: { id, email: `u${id}@example.test`, role: { name: role } },
    });
    return (await tokens.issuePair({ id, email: `u${id}@example.test`, role }, sid, expiresAt)).accessToken;
  }

  it('TC #1: GET /matches/notifications returns up to 100 latest notifications for PLAYER', async () => {
    const notifications = [
      { id: 102, userId: 30, matchId: 11, kind: 'REQUEST_APPROVED', isRead: false, createdAt: new Date() },
      { id: 101, userId: 30, matchId: 11, kind: 'INVITATION', isRead: true, createdAt: new Date(Date.now() - 1000) },
    ];
    prisma.matchNotification.findMany = jest.fn().mockResolvedValue(notifications);

    const token = await access(30, Role.PLAYER);
    const res = await request(app.getHttpServer())
      .get('/matches/notifications')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toHaveLength(2);
    expect(prisma.matchNotification.findMany).toHaveBeenCalledWith({
      where: { userId: 30 },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  });

  it('TC #4: Host approve/reject persists REQUEST_APPROVED and REQUEST_REJECTED notifications', async () => {
    const created: any[] = [];
    prisma.matchNotification.create.mockImplementation(async ({ data }: any) => {
      const row = { id: created.length + 1, ...data, isRead: false, createdAt: new Date() };
      created.push(row);
      return row;
    });

    // Host (10) approves participant 901 (user 80) and rejects 902 (user 90)
    const hostToken = await access(10, Role.PLAYER);
    const p80 = { id: 901, matchId: 11, userId: 80, role: 'MEMBER', status: 'REQUESTED', createdAt: new Date(), updatedAt: new Date(), user: { id: 80, fullName: 'Player 80', email: 'p80@example.test', phone: '0900000080' } };
    const p90 = { id: 902, matchId: 11, userId: 90, role: 'MEMBER', status: 'REQUESTED', createdAt: new Date(), updatedAt: new Date(), user: { id: 90, fullName: 'Player 90', email: 'p90@example.test', phone: '0900000090' } };
    fixture.privateMatch.participants.push(p80, p90);
    fixture.rows.push(p80, p90);

    await request(app.getHttpServer())
      .patch('/matches/11/requests/80/approve')
      .set('Authorization', `Bearer ${hostToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch('/matches/11/requests/90/reject')
      .set('Authorization', `Bearer ${hostToken}`)
      .expect(200);

    expect(created).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: 80, matchId: 11, kind: 'REQUEST_APPROVED' }),
        expect.objectContaining({ userId: 90, matchId: 11, kind: 'REQUEST_REJECTED' }),
      ]),
    );
  });

  it('TC #5: PATCH /matches/notifications/:id/read marks own notification as read', async () => {
    prisma.matchNotification.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const token = await access(30, Role.PLAYER);

    const res = await request(app.getHttpServer())
      .patch('/matches/notifications/102/read')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toEqual({ id: 102, isRead: true });
    expect(prisma.matchNotification.updateMany).toHaveBeenCalledWith({
      where: { id: 102, userId: 30 },
      data: { isRead: true },
    });
  });

  it('TC #6: Cannot mark another user notification as read (returns 404)', async () => {
    prisma.matchNotification.updateMany = jest.fn().mockImplementation(async ({ where }: any) => {
      // Notification 555 belongs to userId 90, not userId 30
      return { count: where.id === 555 && where.userId === 90 ? 1 : 0 };
    });
    const player2Token = await access(30, Role.PLAYER);

    await request(app.getHttpServer())
      .patch('/matches/notifications/555/read')
      .set('Authorization', `Bearer ${player2Token}`)
      .expect(404);
  });

  it('TC #7: Only PLAYER has notifications inbox (OWNER receives 403)', async () => {
    const ownerToken = await access(200, Role.OWNER);

    await request(app.getHttpServer())
      .get('/matches/notifications')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
  });
});
