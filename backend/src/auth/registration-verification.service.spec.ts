import { RegistrationVerificationService } from './registration-verification.service';
import { sendAuthEmail } from './auth-email';
import * as bcrypt from 'bcrypt';
jest.mock('./auth-email', () => ({ sendAuthEmail: jest.fn() }));
describe('Purpose-isolated registration verification', () => {
  let row: any;
  let db: any;
  let service: RegistrationVerificationService;
  beforeEach(async () => {
    jest.resetAllMocks();
    row = { userId: 99, codeHash: await bcrypt.hash('123456', 4), attempts: 0, expiresAt: new Date(Date.now() + 60000), verifiedAt: null, lastSentAt: null };
    db = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 99, email: 'qa@example.test' }) },
      registrationVerification: {
        findUnique: jest.fn().mockImplementation(async () => row),
        update: jest.fn().mockImplementation(async ({ data }) => {
          for (const [key, v] of Object.entries(data)) row[key] = typeof v === 'object' && v && 'increment' in v ? row[key] + (v as any).increment : v;
          return row;
        }),
        updateMany: jest.fn(),
      },
      $queryRaw: jest.fn(),
    };
    db.$transaction = jest.fn(fn => fn(db));
    service = new RegistrationVerificationService(db, {} as any);
  });
  it('hashes new codes and sends only registration-purpose emails', async () => {
    await service.request('qa@example.test');
    expect(row.codeHash).toMatch(/^\$2[aby]\$/);
    expect(sendAuthEmail).toHaveBeenCalledWith(expect.anything(), 'qa@example.test', 'S-Match email verification', expect.any(String));
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(590000);
  });
  it('enforces persisted resend cooldown', async () => {
    row.lastSentAt = new Date();
    await service.request('qa@example.test');
    expect(sendAuthEmail).not.toHaveBeenCalled();
  });
  it('never sends verification to legacy, unknown or already verified accounts', async () => {
    db.user.findFirst.mockResolvedValueOnce(null);
    await service.request('unknown@example.test');
    db.registrationVerification.findUnique.mockResolvedValueOnce(null);
    await service.request('legacy@example.test');
    row.verifiedAt = new Date();
    await service.request('verified@example.test');
    expect(sendAuthEmail).not.toHaveBeenCalled();
  });
  it('consumes a valid code and rejects replay', async () => {
    await expect(service.verify('qa@example.test', '123456')).resolves.toEqual({ verified: true });
    expect(row.codeHash).toBeNull();
    expect(row.verifiedAt).toBeInstanceOf(Date);
    await expect(service.verify('qa@example.test', '123456')).rejects.toThrow();
  });
  it.each(['expired', 'exhausted', 'missing'])('rejects %s proof without verification', async kind => {
    if (kind === 'expired') row.expiresAt = new Date(0);
    if (kind === 'exhausted') row.attempts = 5;
    if (kind === 'missing') row.codeHash = null;
    await expect(service.verify('qa@example.test', '123456')).rejects.toThrow();
    expect(row.verifiedAt).toBeNull();
  });
  it('persists incorrect attempts', async () => {
    await expect(service.verify('qa@example.test', '000000')).rejects.toThrow();
    expect(row.attempts).toBe(1);
  });
  it('releases cooldown after failed delivery without replacing newer proof', async () => {
    (sendAuthEmail as jest.Mock).mockRejectedValueOnce(new Error('SMTP unavailable'));
    await expect(service.request('qa@example.test')).rejects.toThrow();
    expect(db.registrationVerification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 99, verifiedAt: null, codeHash: expect.any(String) }),
      data: { codeHash: null, expiresAt: null, lastSentAt: null },
    }));
  });
});
