import { BRAND } from "@/lib/brand";
import { EMAIL_LOGO } from "@/lib/email-logo";
import type { Mail } from "@/lib/mail";
import { coverFrom } from "../../../../design/covers";

/**
 * The emails eLearn sends. All share one layout, the website's: a coloured heading with a cover drawing, then a white
 * card. The HTML part reads well in any mail app (tables and inline styles, pictures carried inside the message, nothing
 * loaded from the web) and a plain text part says the same.
 */
type Letter = {
  subject: string;
  /** The colours and drawing of the heading: a cover from design/covers.ts, the same ones the website and app use. */
  cover: string;
  /** The line under the title, inside the coloured heading. */
  sub?: string;
  /** The language the title and subtitle are written in, when it is not English. */
  lang?: string;
  /** The grey line a mail app shows beside the subject. */
  preview: string;
  /** The small label above the title, such as "Security notice". */
  label: string;
  title: string;
  /** Who is greeted. Left out for a message that greets nobody. */
  name?: string;
  before: string[];
  /** Facts set out in a box, one per line. */
  details?: [label: string, value: string][];
  /** Words someone else wrote, kept as they wrote them. */
  quote?: string;
  quoteBy?: string;
  button?: { label: string; url: string };
  /** Under the button, such as how long the link works. */
  hint?: string;
  steps?: { title: string; items: string[] };
  after?: string[];
  /** What to do if this was not expected, set apart so it is not missed. */
  warning?: string;
  /** Why this address got the message, if not because an account uses it. */
  reason?: string;
};

export type Audience = "student" | "staff";

const BLUE = "#2449e0";
const INK = "#171c2b";
const SOFT = "#586178";
const LINE = "#e3e7f0";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Narrow screens, and mail apps that follow the reader's dark mode. Everything else is styled inline. */
const STYLE = `
@media (max-width:620px){.wrap{padding:12px 8px !important}.pad{padding-left:22px !important;padding-right:22px !important}.btn{width:100% !important}.btn a{display:block !important}.hero{padding:24px 22px !important}.art{width:64px !important;height:64px !important}.art-cell{width:72px !important}.h1{font-size:22px !important}}
@media (prefers-color-scheme:dark){.bg{background:#0f1218 !important}.card{background:#191d27 !important;border-color:#2b3140 !important}.ink{color:#eef1f8 !important}.soft{color:#a9b2c4 !important}.box{background:#212736 !important;border-color:#2f3749 !important}.rule{border-color:#2b3140 !important}.link{color:#9db8ff !important}.warn{background:#35290c !important;color:#ffe3a3 !important}}
`;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Anyone can sign up with any address and type any name, so a name that reads like a link is left out: eLearn's email
 * must never carry someone else's web address to a stranger.
 */
const greeting = (name: string) => (name && !/[/\\@:<>]|\w\.\w/.test(name) ? `Hello ${name},` : "Hello,");

function render(to: string, l: Letter): Mail {
  const hello = l.name === undefined ? null : greeting(l.name);
  const c = coverFrom(l.cover) ?? coverFrom("general/book/0")!;
  const reason = l.reason ?? `This email was sent to ${to} because an ${BRAND.name} account uses this address.`;
  const text = [
    l.title,
    ...(l.sub ? [l.sub] : []),
    ...(hello ? [hello] : []),
    ...l.before,
    ...(l.details ? [l.details.map(([k, v]) => `${k}: ${v}`).join("\n")] : []),
    ...(l.quote ? [l.quoteBy ? `${l.quoteBy}:\n${l.quote}` : l.quote] : []),
    ...(l.button ? [`${l.button.label}:\n${l.button.url}`] : []),
    ...(l.hint ? [l.hint] : []),
    ...(l.steps ? [`${l.steps.title}:\n${l.steps.items.map((s, i) => `${i + 1}. ${s}`).join("\n")}`] : []),
    ...(l.after ?? []),
    ...(l.warning ? [l.warning] : []),
    `--\n${BRAND.name}, ${BRAND.tagline}\n${reason}`,
  ].join("\n\n") + "\n";

  const p = (s: string) => `<p class="ink" style="margin:0 0 14px;">${escape(s)}</p>`;
  const small = (s: string) => `<p class="soft" style="margin:0 0 10px;font-size:14px;color:${SOFT};">${escape(s)}</p>`;
  const details = l.details
    ? `<table role="presentation" class="box" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;background:#f6f8fd;border:1px solid ${LINE};border-radius:12px;border-collapse:separate;"><tr><td style="padding:14px 18px 4px;">${l.details
        .map(([k, v]) => `<p class="soft" style="margin:0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:${SOFT};">${escape(k)}</p><p class="ink" style="margin:0 0 10px;font-weight:600;word-break:break-word;">${escape(v)}</p>`)
        .join("")}</td></tr></table>`
    : "";
  const quoteBy = l.quoteBy ? `<p class="soft" style="margin:0 0 6px;font-size:13px;font-weight:700;color:${SOFT};">${escape(l.quoteBy)}</p>` : "";
  const quote = l.quote
    ? `${quoteBy}<p class="box ink" style="margin:0 0 20px;padding:14px 18px;background:#f6f8fd;border-left:4px solid ${BLUE};border-radius:8px;white-space:pre-wrap;word-break:break-word;">${escape(l.quote)}</p>`
    : "";
  const button = l.button
    ? `<table role="presentation" class="btn" cellpadding="0" cellspacing="0" style="margin:6px 0 12px;"><tr><td align="center" bgcolor="${BLUE}" style="border-radius:999px;background:${BLUE};background-image:linear-gradient(120deg,#2449e0,#5b3fd6);">
<a href="${escape(l.button.url)}" style="display:inline-block;padding:14px 30px;font:600 16px/1.25 ${FONT};color:#ffffff;text-decoration:none;border-radius:999px;">${escape(l.button.label)}</a>
</td></tr></table>`
    : "";
  const steps = l.steps
    ? `<p class="ink" style="margin:22px 0 10px;font-weight:700;">${escape(l.steps.title)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;">${l.steps.items
        .map((s, i) => `<tr><td width="38" valign="top" style="padding:0 0 10px;"><div class="box link" style="width:26px;height:26px;border-radius:13px;background:#e9eefd;color:${BLUE};font-size:13px;font-weight:700;line-height:26px;text-align:center;">${i + 1}</div></td><td class="ink" valign="top" style="padding:1px 0 10px;font-size:15px;">${escape(s)}</td></tr>`)
        .join("")}</table>`
    : "";
  const warning = l.warning
    ? `<p class="warn" style="margin:14px 0 6px;padding:12px 16px;background:#fff4d6;color:#6b4400;border-radius:10px;font-size:14px;">${escape(l.warning)}</p>`
    : "";
  const fallback = l.button
    ? `<p class="soft rule" style="margin:22px 0 0;padding-top:16px;border-top:1px solid ${LINE};font-size:12px;color:${SOFT};">If the button does not work, copy this address into your browser:<br><a class="link" href="${escape(l.button.url)}" style="color:${BLUE};word-break:break-all;">${escape(l.button.url)}</a></p>`
    : "";

  const lang = l.lang && l.lang !== "en" ? ` lang="${escape(l.lang)}"` : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escape(l.subject)}</title><style>${STYLE}</style></head>
<body class="bg" style="margin:0;padding:0;background:#eef1f8;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;">${escape(l.preview)}${"&#8199;&#847;".repeat(60)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;"><tr><td class="wrap" align="center" style="padding:32px 12px;">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:22px;border-collapse:separate;overflow:hidden;text-align:left;">
<tr><td class="pad rule" style="padding:16px 32px;font-family:${FONT};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px;"><img src="cid:elearn-logo" width="36" height="36" alt="" style="display:block;border:0;"></td><td>
<div class="ink" style="font-size:17px;font-weight:700;line-height:1.2;color:${INK};">${escape(BRAND.name)} <span style="display:inline-block;padding:1px 7px;border-radius:6px;background:${BLUE};color:#ffffff;font-size:10px;vertical-align:middle;">${escape(BRAND.badge)}</span></div>
<div class="soft" style="font-size:12px;line-height:1.4;color:${SOFT};">${escape(BRAND.tagline)}</div></td></tr></table>
</td></tr>
<tr><td class="hero" bgcolor="${c.sea}" style="padding:30px 32px;background-color:${c.sea};background-image:linear-gradient(135deg,${c.sky} 0%,${c.sea} 100%);font-family:${FONT};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="text-align:left;">
<span style="display:inline-block;padding:4px 11px;border-radius:999px;background:${c.glow};color:#1b1b2e;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">${escape(l.label)}</span>
<h1 class="h1"${lang} style="margin:12px 0 0;font-size:27px;line-height:1.3;font-weight:800;color:#ffffff;word-break:break-word;">${escape(l.title)}</h1>
${l.sub ? `<p${lang} style="margin:6px 0 0;font-size:14px;line-height:1.5;color:#e8ecfa;">${escape(l.sub)}</p>` : ""}
</td><td class="art-cell" width="112" align="right" valign="middle"><img class="art" src="cid:elearn-art" width="104" height="104" alt="" style="display:block;border:0;"></td></tr></table>
</td></tr>
<tr><td class="pad ink" style="padding:28px 36px 30px;font:16px/1.6 ${FONT};color:${INK};">
${hello ? p(hello) : ""}${l.before.map(p).join("")}${details}${quote}${button}${l.hint ? small(l.hint) : ""}${steps}${(l.after ?? []).map(small).join("")}${warning}${fallback}
</td></tr>
</table>
<p class="soft" style="max-width:520px;margin:18px auto 0;font:12px/1.6 ${FONT};color:${SOFT};text-align:center;"><strong>${escape(BRAND.name)}</strong> · ${escape(BRAND.tagline)}<br>${escape(reason)}</p>
</td></tr></table>
</body></html>
`;
  const logo = { filename: "elearn-logo.png", content: EMAIL_LOGO, cid: "elearn-logo", contentType: "image/png", contentDisposition: "inline" as const };
  return { to, subject: l.subject, text, html, attachments: [logo], art: c.art };
}

/** Someone else made the account: a school admin or a teacher. */
export function inviteEmail(to: string, a: { name: string; url: string; days: number; audience: Audience; className?: string }): Mail {
  const student = a.audience === "student";
  return render(to, {
    subject: a.className ? `You have been added to ${a.className} on eLearn` : "Welcome to eLearn: choose your password",
    cover: student ? "english/boats/0" : "general/book/0",
    preview: "Choose your password to start using eLearn.",
    label: "New account",
    title: "Welcome to eLearn",
    name: a.name,
    before: [
      a.className ? `You have been added to ${a.className}.` : student ? "Your school made an eLearn account for you." : "Your school made a staff account for you on eLearn.",
      "Choose a password to start using it.",
    ],
    details: [["Sign-in email", to], ...(a.className ? [["Class", a.className] as [string, string]] : [])],
    button: { label: "Choose your password", url: a.url },
    hint: `This link works once, for ${a.days} days.`,
    steps: {
      title: "Then you can",
      items: student
        ? ["Open the eLearn app and sign in with this email address.", "Download your chapters once, then read and listen without internet.", "Ask your teacher a question from inside a chapter."]
        : ["Sign in to the eLearn website with this email address.", "Add chapters from your textbook and check them before students see them.", "Add your students. Each new one gets an email like this."],
    },
    after: [
      "If the link has expired, choose “Forgot password” on the sign-in screen to get a new one.",
      "Were you not expecting this? You can ignore it. Nobody can use the account without this email.",
    ],
  });
}

/** Someone made their own teacher or reviewer account. */
export function signupEmail(to: string, a: { name: string; url: string; role: string; provider?: string }): Mail {
  return render(to, {
    subject: "Welcome to eLearn: your account is waiting for approval",
    cover: "language/lamp/0",
    preview: "Your school admin approves new accounts before they can see classes.",
    label: "Account approval",
    title: "Your eLearn account is ready",
    name: a.name,
    before: [
      `Thank you for signing up as a ${a.role}.`,
      "One step is left: your school admin has to approve the account before you can see any class.",
    ],
    details: [["Sign-in email", to], ["Status", "Waiting for your school admin"]],
    button: { label: "Open eLearn", url: a.url },
    steps: { title: "What happens next", items: ["Your school admin approves your account.", "You sign in and open your classes.", "You add chapters and add your students."] },
    after: [
      a.provider ? `Sign in with the ${a.provider} button you used to sign up.` : "Forgot your password? Choose “Forgot password” on the sign-in page.",
      "If you did not make this account, tell your school admin so it can be removed.",
    ],
  });
}

/** The school admin verified someone who signed up: without this they have no way to know. */
export function approvedEmail(to: string, a: { name: string; url: string; role: string }): Mail {
  const teacher = a.role === "teacher";
  return render(to, {
    subject: "Your eLearn account is approved",
    cover: "language/lamp/0",
    preview: teacher ? "You can now create classes and add students." : "A teacher can now add you to a class.",
    label: "Account approved",
    title: "You are all set",
    name: a.name,
    before: [`Your school admin approved your account. ${teacher ? "You can now create classes and add students." : "A teacher can now add you to a class."}`],
    details: [["Sign-in email", to]],
    button: { label: "Open eLearn", url: a.url },
    after: [],
  });
}

export function resetEmail(to: string, a: { name: string; url: string; minutes: number; reason: "forgot" | "admin" }): Mail {
  const forgot = a.reason === "forgot";
  return render(to, {
    subject: "Reset your eLearn password",
    cover: "maths/compass/1",
    preview: `Your link to choose a new password. It works for ${a.minutes} minutes.`,
    label: "Password reset",
    title: "Choose a new password",
    name: a.name,
    before: [forgot ? "Someone asked to reset the password for this email address." : "Your school admin sent you a link to choose a new password."],
    details: [["Account", to]],
    button: { label: "Choose a new password", url: a.url },
    hint: `This link works once, for ${a.minutes} minutes.`,
    after: [forgot ? "Was it not you? Ignore this email and your password stays the same." : "Your current password keeps working until you use the link."],
  });
}

/** Tells the owner of an account that its password is not what it was. `byAdmin`: an admin set a temporary one. */
export function passwordChangedEmail(to: string, a: { name: string; url: string; byAdmin: boolean }): Mail {
  return render(to, {
    subject: "Your eLearn password was changed",
    cover: "social/scroll/0",
    preview: a.byAdmin ? "Your school admin gave your account a temporary password." : "If this was you, there is nothing to do.",
    label: "Security notice",
    title: "Your password was changed",
    name: a.name,
    details: [["Account", to]],
    before: a.byAdmin
      ? ["Your school admin gave your account a temporary password. Ask them for it. You will choose your own when you sign in."]
      : ["The password for your eLearn account was just changed. Other devices were signed out."],
    button: { label: "Go to sign in", url: a.url },
    after: a.byAdmin ? [] : ["If this was you, there is nothing to do."],
    warning: a.byAdmin
      ? "If you did not ask for this, talk to your school admin."
      : "If it was not you, choose “Forgot password” on the sign-in page now, and tell your school admin.",
  });
}

/** Tells the school admin that someone wrote through the contact page. */
export function inquiryEmail(to: string, a: { name: string; email: string; school: string; topic: string; message: string; url: string }): Mail {
  return render(to, {
    subject: `eLearn contact form: ${a.topic}`,
    cover: "english/bubbles/1",
    preview: `${a.name} wrote through the contact page.`,
    label: "Contact form",
    title: "You have a new message",
    before: ["Someone wrote to your school through the contact page."],
    details: [["From", a.name], ["Email", a.email], ...(a.school ? [["School", a.school] as [string, string]] : []), ["Topic", a.topic.charAt(0).toUpperCase() + a.topic.slice(1)]],
    quote: a.message,
    button: { label: "Open all messages", url: a.url },
    reason: `This email was sent to ${to} because it is the school admin's address for eLearn.`,
  });
}

/** A teacher published a chapter: every student of the class is told, and how to get it. */
export function chapterEmail(to: string, a: {
  name: string; url: string; title: string; subject: string; className: string; teacher?: string; note?: string;
  /** False for a chapter the class has not had before. */
  updated: boolean;
  /** The chapter's own cover, so the email looks like the chapter in the app. */
  cover?: string;
  /** The class's language: the chapter's title is written in it. */
  lang?: string;
}): Mail {
  const who = a.teacher || "Your teacher";
  return render(to, {
    subject: `${a.updated ? "Updated chapter" : "New chapter"}: ${a.title} (${a.subject})`,
    cover: a.cover ?? "general/book/0",
    preview: `${who} ${a.updated ? "updated a chapter for" : "sent a new chapter to"} ${a.className}.`,
    label: a.updated ? "Chapter updated" : "New chapter",
    title: a.title,
    lang: a.lang,
    sub: `${a.subject} · ${a.className}`,
    name: a.name,
    before: [a.updated ? `${who} has updated this chapter for your class.` : `${who} has sent a new chapter to your class.`],
    ...(a.note ? { quoteBy: a.updated ? "What changed" : "A note from your teacher", quote: a.note } : {}),
    button: { label: "Open the chapter", url: a.url },
    steps: {
      title: a.updated ? "To get the new version" : "To start",
      items: [
        "Open the eLearn app while you have internet, and sign in.",
        a.updated ? "Get the update. What you have already studied stays on your phone." : "Download the chapter. You need to do this only once.",
        "Then read, listen and practise, with or without internet.",
      ],
    },
    reason: `This email was sent to ${to} because you are a student of ${a.className} on eLearn.`,
  });
}
