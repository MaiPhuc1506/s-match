import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService API projection (Prisma mock)', () => {
  const select = {
    id: true,
    fullName: true,
    status: true,
    bannedAt: true,
    banReason: true,
    role: { select: { name: true } },
  };
  const record = { id: 8, fullName: null, status: 'ACTIVE', bannedAt: null, banReason: null, role: { name: 'PLAYER' } };
  let prisma: any;
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([record]),
        findUnique: jest.fn().mockResolvedValue(record),
        update: jest.fn().mockResolvedValue({ ...record, status: 'BANNED' }),
      },
      refreshSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      $transaction: jest.fn((cb: any) => cb(prisma)),
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('selects only the approved fields for the list', async () => {
    await expect(service.findAllForApi()).resolves.toEqual([record]);
    expect(prisma.user.findMany).toHaveBeenCalledWith({ select, orderBy: { createdAt: 'desc' } });
  });

  it('selects only the approved fields for a single user, including nullable fullName', async () => {
    await expect(service.findByIdForApi(8)).resolves.toEqual(record);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 8 }, select });
  });

  it('preserves missing-user results for controller handling', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.findByIdForApi(999)).resolves.toBeNull();
  });

  it('keeps the existing internal findById contract', async () => {
    await service.findById(8);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 8 }, include: { role: true } });
  });

  it('allows admin to ban and unban non-admin users while revoking sessions', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ ...record, status: 'ACTIVE', role: { name: 'PLAYER' } });
    await service.banUser(1, 8, 'Policy violation');
    expect(prisma.refreshSession.updateMany).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 8 }, data: expect.objectContaining({ status: 'BANNED', banReason: 'Policy violation' }) }),
    );

    prisma.user.findUnique.mockResolvedValueOnce({ id: 8, status: 'BANNED' });
    prisma.user.update.mockResolvedValueOnce({ ...record, status: 'ACTIVE' });
    await service.unbanUser(8);
    expect(prisma.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { id: 8 }, data: expect.objectContaining({ status: 'ACTIVE', bannedAt: null }) }),
    );
  });
});
