import { UsersService } from './users.service';
import * as bcrypt from 'bcrypt';
describe('Owner provisioning', () => {
  const prisma: any = { user: { findFirst: jest.fn(), create: jest.fn() }, role: { upsert: jest.fn() } };
  const service = new UsersService(prisma);
  beforeEach(() => { jest.clearAllMocks(); prisma.user.findFirst.mockResolvedValue(null); prisma.role.upsert.mockResolvedValue({ id: 2 }); prisma.user.create.mockResolvedValue({ id: 99, fullName: 'Owner' }); });
  it('creates only COURT_OWNER with a hash and returns no password', async () => {
    const result = await service.createCourtOwner({ email: 'Owner@Example.test', password: 'Strong-pass1!', fullName: 'Owner' });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.email).toBe('owner@example.test');
    expect(await bcrypt.compare('Strong-pass1!', data.password)).toBe(true);
    expect(prisma.role.upsert.mock.calls[0][0].where.name).toBe('COURT_OWNER');
    expect(result).toEqual({ id: 99, fullName: 'Owner', role: 'COURT_OWNER' });
  });
  it('rejects existing users without promoting or writing them', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 7 });
    await expect(service.createCourtOwner({ email: 'player@example.test', password: 'Strong-pass1!', fullName: 'Owner' })).rejects.toThrow();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
