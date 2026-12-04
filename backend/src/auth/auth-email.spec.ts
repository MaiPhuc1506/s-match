import { ConfigService } from '@nestjs/config';
import { capturedTestMail } from '../../test/smtp-test-transport';
import { sendAuthEmail } from './auth-email';

describe('Automated SMTP isolation', () => {
  it.each(['S-Match email verification', 'S-Match password recovery'])(
    'captures %s without creating a network transport',
    async subject => {
      // The .invalid SMTP host cannot deliver mail. Success proves the test
      // transport, rather than any configured Gmail account, handled delivery.
      const values = {
        SMTP_HOST: 'no-network.invalid', SMTP_PORT: '465', SMTP_USER: 'test',
        SMTP_PASSWORD: 'test-only', SMTP_FROM: 'sender@example.test',
      };
      const config = { get: (key: keyof typeof values) => values[key] } as ConfigService;
      await sendAuthEmail(config, 'qa@example.test', subject, 'test-only payload');
      expect(capturedTestMail('qa@example.test', subject)).toEqual({
        to: 'qa@example.test', subject, text: 'test-only payload',
      });
    },
  );
});
