import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { capturedTestMail } from './smtp-test-transport';

// Explicit test harness only. The mailbox is never a production controller.
// Its database is an isolated clone; SMTP is replaced by Jest's mail transport.
const enabled = process.env.RUN_REGISTRATION_SIMULATOR === '1';
(enabled ? describe : describe.skip)('Isolated Simulator registration mailbox', () => {
  it('serves the real auth flow to the Simulator using captured test email', async () => {
    const database = new URL(process.env.DATABASE_URL!);
    if (database.pathname !== '/smatch_acceptance_isolated_20261204') {
      throw new Error('Simulator registration test requires the isolated test database');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    let done!: () => void;
    const finished = new Promise<void>(resolve => { done = resolve; });
    const http = app.getHttpAdapter();
    http.get('/__test/mailbox', (req: any, res: any) => {
      if (req.query.email === undefined) return res.json({ isolatedMail: true });
      if (typeof req.query.email !== 'string' || !/^capstone-ui-\d+@example\.test$/.test(req.query.email)) {
        return res.status(400).json({ message: 'Not a registration test fixture' });
      }
      try {
        const message = capturedTestMail(req.query.email, 'S-Match email verification');
        const code = message.text.match(/code is (\d{6})/)?.[1];
        return res.json({ code });
      } catch { return res.status(404).json({ message: 'Test email not captured yet' }); }
    });
    http.post('/__test/finish', (_req: any, res: any) => { res.json({ done: true }); done(); });
    try {
      await app.listen(3102, '127.0.0.1');
      await finished;
    } finally { await app.close(); }
  }, 300000);
});
