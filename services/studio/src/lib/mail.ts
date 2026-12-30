import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import sharp from "sharp";
import { art, type ArtName } from "../../../../design/covers";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/**
 * Outgoing mail: account, password and new-chapter messages. Gmail works with an App Password (Google account → Security → 2-Step Verification
 * → App passwords): SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER=the Gmail address, SMTP_PASS=the 16-letter App Password.
 * Without SMTP settings, local mode prints the message to the studio console instead; production mode sends nothing.
 */
/** `art`: a cover drawing (design/covers.ts) the message shows. It is turned into a picture when the message is sent. */
export type Mail = { to: string; subject: string; text: string; html?: string; attachments?: SendMailOptions["attachments"]; art?: ArtName };

const pictures = new Map<ArtName, Promise<Buffer>>();

/** A cover drawing as a PNG: mail apps do not show SVG. Drawn once, then kept. */
export function artPicture(name: ArtName): Promise<Buffer> {
  let made = pictures.get(name);
  if (!made) {
    const svg = art(name).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" ');
    made = sharp(Buffer.from(svg)).resize(208, 208).png().toBuffer();
    made.catch(() => pictures.delete(name));
    pictures.set(name, made);
  }
  return made;
}

/** The message's own attachments and its drawing. Without the drawing the message still says everything, so it is sent anyway. */
async function attachmentsOf(mail: Mail): Promise<SendMailOptions["attachments"]> {
  if (!mail.art) return mail.attachments;
  try {
    const content = await artPicture(mail.art);
    return [...(mail.attachments ?? []), { filename: "cover.png", content, cid: "elearn-art", contentType: "image/png", contentDisposition: "inline" as const }];
  } catch (e) {
    log("warn", "email picture could not be drawn", undefined, { art: mail.art, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return mail.attachments;
  }
}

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
        pool: true, // a whole class is emailed over one connection, one message after another
        maxConnections: 1,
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
    await transporter().sendMail({ from: s.from || s.user, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, attachments: await attachmentsOf(mail) });
    return "sent";
  } catch (e) {
    log("error", "email could not be sent", undefined, { subject: mail.subject, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return "failed";
  }
}
