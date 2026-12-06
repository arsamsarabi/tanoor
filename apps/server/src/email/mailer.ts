// Sends email through the operator's SMTP server (TANOOR_SMTP_URL).
import nodemailer from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type SendMail = (mail: Mail) => Promise<void>;

export function createMailer(smtp: { url: string; from: string }): SendMail {
  const transport = nodemailer.createTransport(smtp.url);
  return async (mail: Mail): Promise<void> => {
    await transport.sendMail({ from: smtp.from, ...mail });
  };
}
