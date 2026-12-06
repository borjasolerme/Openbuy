/**
 * Transactional email through Resend (https://resend.com/docs/api-reference/emails/send-email):
 * email verification and password reset. Needs RESEND_API_KEY, and EMAIL_FROM
 * on a domain verified in Resend (default "Openbuy <no-reply@openbuy.dev>").
 *
 * Without a key in development, the email is printed to the server console
 * instead, so sign-up works locally. In production a missing key is an error.
 *
 * Relative imports only: the migration script loads auth.ts, which imports this.
 */

const FROM = process.env.EMAIL_FROM || 'Openbuy <no-reply@openbuy.dev>';

interface Email {
  to: string;
  subject: string;
  /** Plain text. The HTML version is built from it. */
  text: string;
  /** One button in the HTML version. */
  action?: { label: string; url: string };
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function html({ text, action }: Email): string {
  const paragraphs = text
    .split('\n\n')
    .map((p) => `<p style="margin:0 0 16px">${escapeHtml(p).replaceAll('\n', '<br>')}</p>`)
    .join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#0a0a0a;color:#fdfdfc;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;color:#0a0a0a;max-width:520px;margin:0 auto;padding:24px">${paragraphs}${button}<p style="margin:32px 0 0;color:#7d8187;font-size:13px">Openbuy · openbuy.dev</p></body></html>`;
}

export async function sendEmail(email: Email): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY is not set: email cannot be sent');
    console.info(`[email, not sent: no RESEND_API_KEY] to ${email.to}: ${email.subject}\n${email.text}${email.action ? `\n${email.action.url}` : ''}`);
    return;
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [email.to],
      subject: email.subject,
      text: email.action ? `${email.text}\n\n${email.action.label}: ${email.action.url}` : email.text,
      html: html(email),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  // The response body may echo the recipient: log the status only.
  if (!response.ok) throw new Error(`Resend refused the email (HTTP ${response.status})`);
}
