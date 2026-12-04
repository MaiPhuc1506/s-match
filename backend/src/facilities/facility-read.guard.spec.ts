import { FacilityReadGuard } from './facility-read.guard';
describe('Facility visibility boundary', () => {
  const prisma: any = { facility: { findUnique: jest.fn() } };
  const auth: any = { canActivate: jest.fn() };
  const guard = new FacilityReadGuard(prisma, auth);
  const req: any = { params: { id: '47' }, user: null };
  const context: any = { switchToHttp: () => ({ getRequest: () => req }) };
  beforeEach(() => { jest.clearAllMocks(); req.user = null; auth.canActivate.mockResolvedValue(true); });
  it('allows public approved facilities', async () => {
    prisma.facility.findUnique.mockResolvedValue({ ownerId: 2, approvalStatus: 'APPROVED' });
    expect(await guard.canActivate(context)).toBe(true);
    expect(auth.canActivate).not.toHaveBeenCalled();
  });
  it.each(['PENDING', 'REJECTED'])('restricts %s facilities to owning Owner and Admin', async approvalStatus => {
    prisma.facility.findUnique.mockResolvedValue({ ownerId: 2, approvalStatus });
    for (const [role, sub, allowed] of [['PLAYER', 2, false], ['COURT_OWNER', 9, false], ['COURT_OWNER', 2, true], ['ADMIN', 1, true]] as const) {
      req.user = { role, sub };
      if (allowed) expect(await guard.canActivate(context)).toBe(true);
      else await expect(guard.canActivate(context)).rejects.toThrow();
    }
    auth.canActivate.mockRejectedValueOnce(new Error('Unauthorized'));
    await expect(guard.canActivate(context)).rejects.toThrow('Unauthorized');
  });
});
