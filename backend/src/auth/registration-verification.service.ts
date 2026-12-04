import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';
import { sendAuthEmail } from './auth-email';

const generic = { message: 'If verification is needed, a code has been sent.' };
@Injectable()
export class RegistrationVerificationService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async request(email: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } },
      select: { id: true, email: true },
    });
    if (!user) return generic;
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const hash = await bcrypt.hash(code, 12);
    const now = new Date();
    const updated = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "userId" FROM "RegistrationVerification" WHERE "userId" = ${user.id} FOR UPDATE`;
      const row = await tx.registrationVerification.findUnique({ where: { userId: user.id } });
      if (!row || row.verifiedAt || (row.lastSentAt && now.getTime() - row.lastSentAt.getTime() < 60000)) return false;
      await tx.registrationVerification.update({ where: { userId: user.id }, data: {
        codeHash: hash, expiresAt: new Date(now.getTime() + 600000), lastSentAt: now, attempts: 0,
      } });
      return true;
    });
    if (updated) {
      try {
        await sendAuthEmail(this.config, user.email, 'S-Match email verification',
          `Your S-Match registration verification code is ${code}. It expires in 10 minutes. If you did not register, ignore this email.`);
      } catch (error) {
        // Release the resend cooldown only for this failed delivery, preserving a newer request.
        await this.prisma.registrationVerification.updateMany({
          where: { userId: user.id, codeHash: hash, verifiedAt: null },
          data: { codeHash: null, expiresAt: null, lastSentAt: null },
        });
        throw error;
      }
    }
    return generic;
  }

  async verify(email: string, code: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } }, select: { id: true },
    });
    if (!user) throw new BadRequestException('Invalid or expired verification code.');
    const valid = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "userId" FROM "RegistrationVerification" WHERE "userId" = ${user.id} FOR UPDATE`;
      const row = await tx.registrationVerification.findUnique({ where: { userId: user.id } });
      if (!row || row.verifiedAt || !row.codeHash || !row.expiresAt || row.expiresAt <= new Date() || row.attempts >= 5) return false;
      if (!await bcrypt.compare(code, row.codeHash)) {
        await tx.registrationVerification.update({ where: { userId: user.id }, data: { attempts: { increment: 1 } } });
        return false;
      }
      await tx.registrationVerification.update({ where: { userId: user.id },
        data: { verifiedAt: new Date(), codeHash: null, expiresAt: null } });
      return true;
    });
    if (!valid) throw new BadRequestException('Invalid or expired verification code.');
    return { verified: true };
  }
}
