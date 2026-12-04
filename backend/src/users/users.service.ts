import * as bcrypt from 'bcrypt';
import { ConflictException } from '@nestjs/common';
import { RegisterDto } from '../auth/dto/register.dto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RoleName, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const API_USER_SELECT = {
  id: true,
  fullName: true,
  status: true,
  bannedAt: true,
  banReason: true,
  role: { select: { name: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async createCourtOwner(dto: RegisterDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > 72) throw new BadRequestException('Password is too long');
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
    if (existing) throw new ConflictException('Email is already registered');
    try {
      const user = await this.createUser({ email, passwordHash: await bcrypt.hash(dto.password, 12),
        fullName: dto.fullName, phone: dto.phoneNumber, role: RoleName.COURT_OWNER });
      return { id: user.id, fullName: user.fullName, role: RoleName.COURT_OWNER };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  findAllForApi() {
    return this.prisma.user.findMany({
      select: API_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  findByIdForApi(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: API_USER_SELECT,
    });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
  }

  findById(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
  }

  findAll() {
    return this.prisma.user.findMany({
      include: { role: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(params: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone?: string;
    role: RoleName;
  }) {
    const role = await this.prisma.role.upsert({
      where: { name: params.role },
      update: {},
      create: { name: params.role },
    });

    return this.prisma.user.create({
      data: {
        email: params.email,
        password: params.passwordHash,
        fullName: params.fullName,
        phone: params.phone,
        roleId: role.id,
      },
      include: { role: true },
    });
  }

  async banUser(adminId: number, targetUserId: number, reason?: string) {
    if (adminId === targetUserId) {
      throw new BadRequestException('Admin cannot ban their own account.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { role: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${targetUserId} not found`);
    }
    if (user.role?.name === RoleName.ADMIN) {
      throw new ForbiddenException('Cannot ban an ADMIN account.');
    }
    if (user.status === UserStatus.BANNED) {
      throw new BadRequestException('User is already banned.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.refreshSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.user.update({
        where: { id: targetUserId },
        data: {
          status: UserStatus.BANNED,
          bannedAt: new Date(),
          banReason: reason?.trim() || null,
        },
        select: API_USER_SELECT,
      });
    });
  }

  async unbanUser(targetUserId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, status: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${targetUserId} not found`);
    }
    if (user.status === UserStatus.ACTIVE) {
      throw new BadRequestException('User is already active.');
    }
    return this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        status: UserStatus.ACTIVE,
        bannedAt: null,
        banReason: null,
      },
      select: API_USER_SELECT,
    });
  }
}
