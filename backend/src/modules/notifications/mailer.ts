// Email delivery. With RESEND_API_KEY and EMAIL_FROM set it sends through Resend;
// otherwise (development, tests) it records the message and logs a one-line summary.
export interface Mail { to: string; subject: string; text: string }

export const sentMail: Mail[] = [];

export async function sendMail(mail: Mail) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
    });
    if (!r.ok) throw new Error(`Email provider answered ${r.status}`);
    return;
  }
  sentMail.push(mail);
  if (sentMail.length > 500) sentMail.shift();
  if (process.env.NODE_ENV !== "test") console.log(`[mail] to=${mail.to.replace(/(.).*(@.*)/, "$1***$2")} subject="${mail.subject}"`);
}
