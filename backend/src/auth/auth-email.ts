import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export async function sendAuthEmail(config: ConfigService, to: string, subject: string, text: string) {
  const host = config.get<string>('SMTP_HOST');
  const port = Number(config.get<string>('SMTP_PORT'));
  const user = config.get<string>('SMTP_USER'), pass = config.get<string>('SMTP_PASSWORD');
  const from = config.get<string>('SMTP_FROM');
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from) {
    throw new ServiceUnavailableException('Email delivery is not configured.');
  }
  const transport = nodemailer.createTransport({ host, port, secure: port === 465,
    requireTLS: port !== 465, auth: { user, pass }, connectionTimeout: 10000, socketTimeout: 10000 });
  try { await transport.sendMail({ from, to, subject, text }); }
  catch { throw new ServiceUnavailableException('Unable to send email. Please try again later.'); }
  finally { transport.close(); }
}
