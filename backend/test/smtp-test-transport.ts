/**
 * Jest-only mail transport. Every automated backend suite uses this setup,
 * including opt-in live database tests. Production never imports this file.
 * OTPs stay in memory and are consumed only by the test verification endpoint.
 */
// Dummy values are confined to the Jest process. Automated tests never need
// or reuse the Gmail sender's credentials from backend/.env.
Object.assign(process.env, {
  SMTP_HOST: 'smtp.test.invalid',
  SMTP_PORT: '465',
  SMTP_USER: 'isolated-test',
  SMTP_PASSWORD: 'isolated-test-only',
  SMTP_FROM: 'sender@example.test',
});

jest.mock('nodemailer', () => {
  const messages: { to: string; subject: string; text: string }[] = [];
  return {
    __testMessages: messages,
    createTransport: () => ({
      sendMail: async (mail: { to: string; subject: string; text: string }) => {
        messages.push({ to: mail.to, subject: mail.subject, text: mail.text });
        return { accepted: [mail.to], rejected: [], messageId: 'isolated-test-mail' };
      },
      verify: async () => true,
      close: () => {},
    }),
  };
});

export function capturedTestMail(to: string, subject: string): { to: string; subject: string; text: string } {
  const messages = jest.requireMock('nodemailer').__testMessages as { to: string; subject: string; text: string }[];
  const mail = [...messages].reverse().find(m => m.to === to && m.subject === subject);
  if (!mail) throw new Error('Expected isolated test email was not captured');
  return mail;
}

beforeEach(() => {
  jest.requireMock('nodemailer').__testMessages.length = 0;
});
