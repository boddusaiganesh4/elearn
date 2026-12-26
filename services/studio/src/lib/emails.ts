import type { Mail } from "@/lib/mail";

/**
 * The account emails. Each has an HTML part that reads well in any mail app (tables and inline styles, no pictures to
 * load) and a plain text part that says the same.
 */
type Letter = {
  subject: string;
  /** The grey line a mail app shows beside the subject. */
  preview: string;
  title: string;
  name: string;
  before: string[];
  button?: { label: string; url: string };
  /** Under the button, such as how long the link works. */
  hint?: string;
  steps?: { title: string; items: string[] };
  after?: string[];
};

export type Audience = "student" | "staff";

const BLUE = "#1f4fd8";
const INK = "#1b2233";
const SOFT = "#5a6478";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Anyone can sign up with any address and type any name, so a name that reads like a link is left out: eLearn's email
 * must never carry someone else's web address to a stranger.
 */
const greeting = (name: string) => (name && !/[/\\@:<>]|\w\.\w/.test(name) ? `Hello ${name},` : "Hello,");

function render(to: string, l: Letter): Mail {
  const hello = greeting(l.name);
  const footer = `This email was sent to ${to} because an eLearn account uses this address.`;
  const text = [
    l.title,
    hello,
    ...l.before,
    ...(l.button ? [`${l.button.label}:\n${l.button.url}`] : []),
    ...(l.hint ? [l.hint] : []),
    ...(l.steps ? [`${l.steps.title}:\n${l.steps.items.map((s) => `- ${s}`).join("\n")}`] : []),
    ...(l.after ?? []),
    `--\neLearn. ${footer}`,
  ].join("\n\n") + "\n";

  const p = (s: string, style = "") => `<p style="margin:0 0 14px;${style}">${escape(s)}</p>`;
  const button = l.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 14px;"><tr><td style="border-radius:10px;background:${BLUE};">
<a href="${escape(l.button.url)}" style="display:inline-block;padding:13px 26px;font:600 16px/1.2 ${FONT};color:#ffffff;text-decoration:none;border-radius:10px;">${escape(l.button.label)}</a>
</td></tr></table>`
    : "";
  const fallback = l.button
    ? `<p style="margin:18px 0 0;padding-top:16px;border-top:1px solid #e6e9f0;font-size:13px;color:${SOFT};">If the button does not work, copy this address into your browser:<br><a href="${escape(l.button.url)}" style="color:${BLUE};word-break:break-all;">${escape(l.button.url)}</a></p>`
    : "";
  const steps = l.steps
    ? `<div style="margin:6px 0 16px;padding:14px 18px;background:#f4f7ff;border-radius:12px;">
<p style="margin:0 0 6px;font-weight:600;">${escape(l.steps.title)}</p>
<ul style="margin:0;padding-left:20px;">${l.steps.items.map((s) => `<li style="margin:0 0 4px;">${escape(s)}</li>`).join("")}</ul>
</div>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(l.subject)}</title></head>
<body style="margin:0;padding:0;background:#f2f4f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escape(l.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f8;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e6ee;border-radius:16px;overflow:hidden;">
<tr><td style="background:${BLUE};padding:18px 28px;font:700 20px/1.2 ${FONT};color:#ffffff;">eLearn</td></tr>
<tr><td style="padding:28px;font:16px/1.55 ${FONT};color:${INK};text-align:left;">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escape(l.title)}</h1>
${p(hello)}${l.before.map((s) => p(s)).join("")}${button}${l.hint ? p(l.hint, `font-size:13px;color:${SOFT};`) : ""}${steps}${(l.after ?? []).map((s) => p(s, `font-size:14px;color:${SOFT};`)).join("")}${fallback}
</td></tr>
</table>
<p style="max-width:520px;margin:14px auto 0;font:12px/1.5 ${FONT};color:${SOFT};">${escape(footer)}</p>
</td></tr></table>
</body></html>
`;
  return { to, subject: l.subject, text, html };
}

/** Someone else made the account: a school admin or a teacher. */
export function inviteEmail(to: string, a: { name: string; url: string; days: number; audience: Audience; className?: string }): Mail {
  const student = a.audience === "student";
  return render(to, {
    subject: a.className ? `You have been added to ${a.className} on eLearn` : "Welcome to eLearn: choose your password",
    preview: "Choose your password to start using eLearn.",
    title: "Welcome to eLearn",
    name: a.name,
    before: [
      a.className ? `You have been added to ${a.className}.` : student ? "Your school made an eLearn account for you." : "Your school made a staff account for you on eLearn.",
      `Your sign-in email is ${to}. Choose a password to start.`,
    ],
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
    preview: "Your school admin approves new accounts before they can see classes.",
    title: "Your eLearn account is ready",
    name: a.name,
    before: [
      `Thank you for signing up as a ${a.role}.`,
      "One step is left: your school admin has to approve the account before you can see any class.",
    ],
    button: { label: "Open eLearn", url: a.url },
    steps: { title: "What happens next", items: ["Your school admin approves your account.", "You sign in and open your classes.", "You add chapters and add your students."] },
    after: [
      a.provider ? `Sign in with the ${a.provider} button you used to sign up.` : "Forgot your password? Choose “Forgot password” on the sign-in page.",
      "If you did not make this account, tell your school admin so it can be removed.",
    ],
  });
}

export function resetEmail(to: string, a: { name: string; url: string; minutes: number; reason: "forgot" | "admin" }): Mail {
  const forgot = a.reason === "forgot";
  return render(to, {
    subject: "Reset your eLearn password",
    preview: `Your link to choose a new password. It works for ${a.minutes} minutes.`,
    title: "Choose a new password",
    name: a.name,
    before: [forgot ? "Someone asked to reset the password for this email address." : "Your school admin sent you a link to choose a new password."],
    button: { label: "Choose a new password", url: a.url },
    hint: `This link works once, for ${a.minutes} minutes.`,
    after: [forgot ? "Was it not you? Ignore this email and your password stays the same." : "Your current password keeps working until you use the link."],
  });
}

/** Tells the owner of an account that its password is not what it was. `byAdmin`: an admin set a temporary one. */
export function passwordChangedEmail(to: string, a: { name: string; url: string; byAdmin: boolean }): Mail {
  return render(to, {
    subject: "Your eLearn password was changed",
    preview: a.byAdmin ? "Your school admin gave your account a temporary password." : "If this was you, there is nothing to do.",
    title: "Your password was changed",
    name: a.name,
    before: a.byAdmin
      ? ["Your school admin gave your account a temporary password. Ask them for it. You will choose your own when you sign in."]
      : ["The password for your eLearn account was just changed. Other devices were signed out."],
    button: { label: "Go to sign in", url: a.url },
    after: a.byAdmin
      ? ["If you did not ask for this, talk to your school admin."]
      : ["If this was you, there is nothing to do.", "If it was not you, choose “Forgot password” on the sign-in page now, and tell your school admin."],
  });
}
