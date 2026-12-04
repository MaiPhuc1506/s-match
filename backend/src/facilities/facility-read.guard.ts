import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FacilityReadGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly auth: RolesGuard) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return false;
    const facility = await this.prisma.facility.findUnique({ where: { id }, select: { ownerId: true, approvalStatus: true } });
    if (!facility) throw new NotFoundException('Facility not found');
    if (facility.approvalStatus === 'APPROVED') return true;
    await this.auth.canActivate(context);
    if (req.user.role === 'ADMIN' || (req.user.role === 'COURT_OWNER' && req.user.sub === facility.ownerId)) return true;
    throw new ForbiddenException('Facility is not approved for player access');
  }
}
