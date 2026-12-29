import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/**
 * Outgoing mail: account and password messages. Gmail works with an App Password (Google account → Security → 2-Step Verification
 * → App passwords): SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER=the Gmail address, SMTP_PASS=the 16-letter App Password.
 * Without SMTP settings, local mode prints the message to the studio console instead; production mode sends nothing.
 */
export type Mail = { to: string; subject: string; text: string; html?: string; attachments?: SendMailOptions["attachments"] };

/** Made-up addresses (RFC 2606 and local names). Sending to them only bounces and harms the sender's standing. */
export const madeUpAddress = (to: string) => /@(?:[^@]*\.)?(?:example|test|invalid|localhost|local)$|@(?:[^@]*\.)?example\.(?:com|net|org)$/i.test(to);

let transport: { key: string; t: Transporter } | null = null;

export const mailConfigured = () => !!(env().smtp.host && env().smtp.user && env().smtp.pass);

function transporter(): Transporter {
  const s = env().smtp;
  const key = `${s.host}:${s.port}:${s.user}`;
  if (transport?.key !== key) {
    transport = {
      key,
      t: nodemailer.createTransport({
        host: s.host,
        port: s.port,
        secure: s.port === 465, // 465: TLS from the start; 587: STARTTLS (required below)
        requireTLS: s.port !== 465,
        auth: { user: s.user, pass: s.pass },
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 30_000,
      }),
    };
  }
  return transport.t;
}

/** Sends a message. Never throws: a failure is logged without the message body (it may hold a reset link). */
export async function sendMail(mail: Mail): Promise<"sent" | "printed" | "skipped" | "failed"> {
  if (!mailConfigured()) {
    if (env().production) {
      log("error", "email is not configured (SMTP_HOST, SMTP_USER, SMTP_PASS): message not sent", undefined, { subject: mail.subject });
      return "skipped";
    }
    // Local mode: show the message on the studio console so the flow can be tried without a mail account.
    process.stdout.write(`\n--- email (not sent: SMTP is not configured) ---\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n--- end of email ---\n\n`);
    return "printed";
  }
  if (madeUpAddress(mail.to)) return "skipped";
  try {
    const s = env().smtp;
    await transporter().sendMail({ from: s.from || s.user, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, attachments: mail.attachments });
    return "sent";
  } catch (e) {
    log("error", "email could not be sent", undefined, { subject: mail.subject, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return "failed";
  }
}
