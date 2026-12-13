import { RegistrationVerificationService } from './registration-verification.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { Prisma, RoleName, UserStatus } from '@prisma/client';
import { AuthTokensService } from './auth-tokens.service';
import { OAuth2Client } from 'google-auth-library';

const google = new OAuth2Client();
const OWNER_PENDING_REASON = 'OWNER_APPROVAL_PENDING';

const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGIN_ATTEMPTS = 10;

@Injectable()
export class AuthService {
  private readonly failedLoginAttempts = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: AuthTokensService,
    @Optional() private readonly verification?: RegistrationVerificationService,
  ) {}

  private assertLoginNotRateLimited(email: string, now = Date.now()) {
    const recent = (this.failedLoginAttempts.get(email) ?? []).filter(
      (ts) => now - ts < LOGIN_RATE_LIMIT_WINDOW_MS,
    );
    if (recent.length > 0) {
      this.failedLoginAttempts.set(email, recent);
    } else {
      this.failedLoginAttempts.delete(email);
    }
    if (recent.length >= MAX_FAILED_LOGIN_ATTEMPTS) {
      throw new HttpException(
        'Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau 15 phút.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailedLoginAttempt(email: string, now = Date.now()) {
    if (this.failedLoginAttempts.size > 5000) {
      this.failedLoginAttempts.clear();
    }
    const recent = (this.failedLoginAttempts.get(email) ?? []).filter(
      (ts) => now - ts < LOGIN_RATE_LIMIT_WINDOW_MS,
    );
    recent.push(now);
    this.failedLoginAttempts.set(email, recent);
  }

  async register(registerDto: RegisterDto) {
    const registrationRole = registerDto.registrationRole ?? RoleName.PLAYER;
    if (registrationRole !== RoleName.PLAYER && registrationRole !== RoleName.COURT_OWNER) {
      throw new BadRequestException('Invalid registration role');
    }
    const email = registerDto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existingUser) {
      throw new BadRequestException('Email đã được sử dụng');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    try {
      const newUser = await this.prisma.user.create({
        data: {
          email,
          registrationVerification: { create: {} },
          password: hashedPassword,
          fullName: registerDto.fullName,
          phone: registerDto.phoneNumber,
          ...(registrationRole === RoleName.COURT_OWNER ? { status: UserStatus.BANNED, banReason: OWNER_PENDING_REASON, bannedAt: new Date() } : {}),
          role: {
            connectOrCreate: {
              where: { name: registrationRole },
              create: { name: registrationRole },
            },
          },
        },
        select: { id: true, email: true, fullName: true },
      });

      let verificationDeliveryPending = false;
      try { await this.verification?.request(email); }
      catch { verificationDeliveryPending = true; }
      return {
        requiresEmailVerification: true,
        verificationDeliveryPending,
        message: 'Check your email to verify your account.',
        data: {
          id: newUser.id,
          email: newUser.email,
          fullName: newUser.fullName,
          role: registrationRole === RoleName.COURT_OWNER ? 'Court Owner' : 'Player',
        },
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        (Array.isArray(error.meta?.target)
          ? error.meta.target.includes('email')
          : typeof error.meta?.target === 'string' && error.meta.target.includes('email'))
      ) {
        throw new BadRequestException('Email đã được sử dụng');
      }
      throw error;
    }
  }

  async login(loginDto: LoginDto) {
  const email = loginDto.email.trim().toLowerCase();
  this.assertLoginNotRateLimited(email);

  const user = await this.prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    include: { role: true, registrationVerification: true, googleIdentity: { select: { localPasswordConfirmed: true } } },
  });

  if (!user) {
    this.recordFailedLoginAttempt(email);
    throw new UnauthorizedException('Sai email hoặc mật khẩu');
  }

  const isPasswordValid = await bcrypt.compare(loginDto.password, user.password);
  if (!isPasswordValid) {
    this.recordFailedLoginAttempt(email);
    throw new UnauthorizedException('Sai email hoặc mật khẩu');
  }

  if (user.status === UserStatus.BANNED) {
    throw new ForbiddenException(user.banReason === OWNER_PENDING_REASON ? 'Tài khoản Court Owner đang chờ Admin phê duyệt.' : 'Tài khoản của bạn đã bị khóa bởi quản trị viên');
  }

  if (user.registrationVerification && !user.registrationVerification.verifiedAt) {
    throw new ForbiddenException({ code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email before signing in.' });
  }
  this.failedLoginAttempts.delete(email);

  if (user.googleIdentity?.localPasswordConfirmed === false) {
    await this.prisma.googleIdentity.update({ where: { userId: user.id }, data: { localPasswordConfirmed: true } });
  }
  return this.issueSession(user);
  }

  private async googleIdentity(idToken: string) {
    const audience = process.env.GOOGLE_SERVER_CLIENT_ID?.trim();
    if (!audience) throw new ServiceUnavailableException('Google Sign-In is not configured');
    try {
      const claims = (await google.verifyIdToken({ idToken, audience })).getPayload();
      if (!claims?.sub || !claims.email_verified || !claims.email) throw new Error();
      return { subject: claims.sub, email: claims.email.trim().toLowerCase(), name: claims.name };
    } catch {
      throw new UnauthorizedException('Invalid Google identity token');
    }
  }

  async loginGoogle(idToken: string, requestedRole?: 'PLAYER' | 'COURT_OWNER') {
    if (requestedRole !== undefined && requestedRole !== RoleName.PLAYER && requestedRole !== RoleName.COURT_OWNER) throw new BadRequestException('Invalid registration role');
    const registrationRole = requestedRole ?? RoleName.PLAYER;
    const { subject, email, name } = await this.googleIdentity(idToken);
    const bound = async () => (await this.prisma.googleIdentity.findUnique({
      where: { subject }, select: { user: { include: { role: true } } },
    }))?.user ?? null;
    let user = await bound();
    if (!user) {
      const existing = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
      if (existing) throw new ConflictException('Sign in to the existing account before linking Google');
      try {
        user = await this.prisma.user.create({ data: {
          googleIdentity: { create: { subject, onboardingPending: registrationRole === RoleName.PLAYER } }, email, fullName: name,
          ...(registrationRole === RoleName.COURT_OWNER ? { status: UserStatus.BANNED, banReason: OWNER_PENDING_REASON, bannedAt: new Date() } : {}),
          password: await bcrypt.hash(randomUUID() + randomUUID(), 12),
          role: { connectOrCreate: { where: { name: registrationRole }, create: { name: registrationRole } } },
        }, include: { role: true } });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        user = await bound();
        if (!user) throw new ConflictException('Sign in to the existing account before linking Google');
      }
    }
    if (requestedRole && user.role.name !== requestedRole) throw new ConflictException('This Google account already has a different role');
    if (user.status === UserStatus.BANNED) {
      throw new ForbiddenException(user.banReason === OWNER_PENDING_REASON ? 'Tài khoản Court Owner đang chờ Admin phê duyệt.' : 'Tài khoản của bạn đã bị khóa bởi quản trị viên');
    }
    await this.prisma.registrationVerification.updateMany({
      where: { userId: user.id, verifiedAt: null },
      data: { verifiedAt: new Date(), codeHash: null, expiresAt: null },
    });
    return {
      ...(await this.issueSession(user)),
      needsOnboarding: (await this.prisma.googleIdentity.findUnique({
        where: { userId: user.id }, select: { onboardingPending: true },
      }))?.onboardingPending === true,
    };
  }

  async googleOnboardingStatus(userId: number) {
    const identity = await this.prisma.googleIdentity.findUnique({ where: { userId }, select: { onboardingPending: true } });
    return { needsOnboarding: identity?.onboardingPending === true };
  }

  async googleLinkStatus(userId: number) {
    const identity = await this.prisma.googleIdentity.findUnique({ where: { userId }, select: { userId: true } });
    return { linked: identity !== null };
  }

  async linkGoogle(userId: number, idToken: string) {
    const { subject, email } = await this.googleIdentity(idToken);
    try {
      return await this.prisma.$transaction(async (db) => {
        const user = await db.user.findFirst({ where: { id: userId, email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
        if (!user) throw new ConflictException('Google identity does not match this account');
        const existing = await db.googleIdentity.findUnique({ where: { userId } });
        if (existing && existing.subject !== subject) throw new ConflictException('Account already linked');
        if (!existing) await db.googleIdentity.create({ data: { subject, userId, localPasswordConfirmed: true } });
        return { linked: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Google identity is already linked');
      }
      throw error;
    }
  }

  private async issueSession(user: { id: number; email: string; fullName: string | null; role: { name: RoleName } }) {
  const roleName = user.role?.name;
  if (!roleName || !Object.values(RoleName).includes(roleName)) {
    throw new UnauthorizedException('Tài khoản không có quyền hợp lệ');
  }
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const { accessToken, refreshToken } = await this.tokens.issuePair(
    { id: user.id, email: user.email, role: roleName }, sessionId, expiresAt,
  );
  await this.prisma.refreshSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      refreshTokenHash: this.tokens.hashRefreshToken(refreshToken),
      expiresAt,
    },
  });

  return {
    message: 'Đăng nhập thành công',
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: roleName,
    },
  };
}

  async refreshTokens(refreshToken: string) {
    const payload = await this.tokens.verify(refreshToken, 'refresh');
    const session = await this.prisma.refreshSession.findUnique({
      where: { id: payload.sid },
      include: { user: { select: { id: true, email: true, status: true, banReason: true, role: { select: { name: true } }, registrationVerification: true } } },
    });
    if (!session || (session.user?.registrationVerification && !session.user.registrationVerification.verifiedAt) || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
    if (!this.tokens.matchesRefreshHash(refreshToken, session.refreshTokenHash)) {
      await this.revokeSession(payload.sub, payload.sid);
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
    const user = session.user;
    if (user?.status === UserStatus.BANNED) {
      await this.revokeSession(payload.sub, payload.sid);
      throw new ForbiddenException(user.banReason === OWNER_PENDING_REASON
        ? 'Tài khoản Court Owner đang chờ Admin phê duyệt.'
        : 'Tài khoản của bạn đã bị khóa bởi quản trị viên');
    }
    const role = user?.role?.name;
    if (!user || !role || !Object.values(RoleName).includes(role)) {
      await this.revokeSession(payload.sub, payload.sid);
      throw new UnauthorizedException('Tài khoản không có quyền hợp lệ');
    }
    const pair = await this.tokens.issuePair(
      { id: user.id, email: user.email, role }, session.id, session.expiresAt,
    );
    // Compare-and-swap: PostgreSQL rechecks the predicate after a competing update.
    const rotated = await this.prisma.refreshSession.updateMany({
      where: {
        id: session.id,
        userId: payload.sub,
        refreshTokenHash: session.refreshTokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { refreshTokenHash: this.tokens.hashRefreshToken(pair.refreshToken), lastUsedAt: new Date() },
    });
    if (rotated.count !== 1) {
      // Commit revocation before returning 401; do not roll it back by throwing in a transaction.
      await this.revokeSession(payload.sub, payload.sid);
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
    return pair;
  }

  private revokeSession(userId: number, sessionId: string) {
    return this.prisma.refreshSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logout(userId: number, sessionId: string) {
    await this.revokeSession(userId, sessionId);
    return { message: 'Đăng xuất thành công' };
  }
}
