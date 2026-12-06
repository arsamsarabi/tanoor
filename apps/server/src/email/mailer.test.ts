import { afterAll, expect, test } from 'bun:test';
import { startFakeSmtp } from '@/testing';
import { createMailer } from './mailer';

const smtp = await startFakeSmtp();
afterAll(() => smtp.stop());

test('sends through the SMTP server with the configured sender', async () => {
  const send = createMailer({ url: `smtp://127.0.0.1:${smtp.port}`, from: 'Tanoor <t@example.com>' });
  await send({ to: 'ada@example.com', subject: 'Hello', text: 'Body', html: '<p>Body</p>' });
  const mail = await smtp.waitFor((m) => m.includes('Subject: Hello'));
  expect(mail).toContain('From: Tanoor <t@example.com>');
  expect(mail).toContain('To: ada@example.com');
});
