import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import {
  CLOUDFLARE_DAILY_LIMIT,
  html,
  mailer,
  parseFrom,
  passwordResetEmail,
  type ReserveSend,
  reserveOnLedger,
  sendEmail,
  verificationEmail,
} from './email.ts';

const MAIL_ENV = [
  'MAILER_PROVIDER',
  'RESEND_API_KEY',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_EMAIL_API_TOKEN',
  'EMAIL_FROM',
  'NODE_ENV',
  'MAIL_QUOTA_URL',
  'MAIL_QUOTA_TOKEN',
] as const;
// Next types NODE_ENV as read-only; the tests need to set it.
const env = process.env as Record<string, string | undefined>;
const saved = Object.fromEntries(MAIL_ENV.map((k) => [k, env[k]]));

const ACCOUNT = '0123456789abcdef0123456789abcdef';
const CF_URL = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/email/sending/send`;
const LINK = 'https://openbuy.dev/api/auth/verify-email?token=abc&callbackURL=%2Femail-verified';

const cloudflareOk = (result: object = {}) =>
  Response.json({
    success: true,
    errors: [],
    messages: [],
    result: { message_id: 'm1', delivered: ['ada@example.com'], permanent_bounces: [], queued: [], suppressed_recipients: [], ...result },
  });

type Call = { url: string; init: RequestInit; body: Record<string, unknown> };

function stubFetch(respond: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    return respond();
  });
  return calls;
}

const header = (call: Call, name: string) => new Headers(call.init.headers).get(name);

/** A daily Cloudflare send is always left. */
const allow: ReserveSend = async () => true;

function setEnv(values: Partial<Record<(typeof MAIL_ENV)[number], string>>) {
  for (const k of MAIL_ENV) delete process.env[k];
  Object.assign(process.env, values);
}

beforeEach(() => setEnv({}));
afterEach(() => {
  mock.restoreAll();
  for (const k of MAIL_ENV) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

describe('mailer configuration', () => {
  it('uses Resend when MAILER_PROVIDER is not set', () => {
    assert.deepEqual(mailer({ RESEND_API_KEY: 're_1' }), {
      provider: 'resend',
      apiKey: 're_1',
      from: 'Openbuy <no-reply@openbuy.dev>',
    });
  });

  it('picks Cloudflare only when asked, whatever else is set', () => {
    const env = {
      MAILER_PROVIDER: ' Cloudflare ',
      RESEND_API_KEY: 're_1',
      CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
      CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1',
      EMAIL_FROM: 'Openbuy <hi@openbuy.dev>',
    };
    assert.deepEqual(mailer(env), { provider: 'cloudflare', accountId: ACCOUNT, apiToken: 'cf_1', from: 'Openbuy <hi@openbuy.dev>' });
    assert.equal(mailer({ ...env, MAILER_PROVIDER: '' }).provider, 'resend');
    assert.equal(mailer({ ...env, MAILER_PROVIDER: 'resend' }).provider, 'resend');
  });

  it('refuses an unknown provider, even in development', () => {
    assert.throws(() => mailer({ MAILER_PROVIDER: 'sendgrid', RESEND_API_KEY: 're_1' }), /MAILER_PROVIDER must be "resend" or "cloudflare"/);
  });

  it('prints to the console in development without credentials', () => {
    assert.deepEqual(mailer({}), { provider: 'console', missing: 'RESEND_API_KEY' });
    assert.deepEqual(mailer({ MAILER_PROVIDER: 'cloudflare' }), {
      provider: 'console',
      missing: 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN',
    });
  });

  it('fails in production without credentials', () => {
    assert.throws(() => mailer({ NODE_ENV: 'production' }), /RESEND_API_KEY is not set/);
    assert.throws(
      () => mailer({ NODE_ENV: 'production', MAILER_PROVIDER: 'cloudflare', RESEND_API_KEY: 're_1' }),
      /CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN not set/,
    );
  });

  it('fails on half a Cloudflare setup, even in development', () => {
    assert.throws(() => mailer({ MAILER_PROVIDER: 'cloudflare', CLOUDFLARE_ACCOUNT_ID: ACCOUNT }), /^Error: CLOUDFLARE_EMAIL_API_TOKEN not set/);
    assert.throws(() => mailer({ MAILER_PROVIDER: 'cloudflare', CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1' }), /^Error: CLOUDFLARE_ACCOUNT_ID not set/);
  });

  it('splits the sender for Cloudflare', () => {
    assert.deepEqual(parseFrom('Openbuy <no-reply@openbuy.dev>'), { address: 'no-reply@openbuy.dev', name: 'Openbuy' });
    assert.deepEqual(parseFrom('"Openbuy, Inc" <a@openbuy.dev>'), { address: 'a@openbuy.dev', name: 'Openbuy, Inc' });
    assert.deepEqual(parseFrom(' no-reply@openbuy.dev '), { address: 'no-reply@openbuy.dev' });
    assert.deepEqual(parseFrom('<no-reply@openbuy.dev>'), { address: 'no-reply@openbuy.dev' });
  });
});

describe('sending with Resend (default)', () => {
  it('sends the verification email once, to Resend only', async () => {
    setEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1' });
    const calls = stubFetch(() => Response.json({ id: 'e1' }));
    await sendEmail(verificationEmail('ada@example.com', LINK));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.resend.com/emails');
    assert.equal(header(calls[0], 'authorization'), 'Bearer re_1');
    assert.deepEqual(calls[0].body.to, ['ada@example.com']);
    assert.equal(calls[0].body.from, 'Openbuy <no-reply@openbuy.dev>');
    assert.equal(calls[0].body.subject, 'Confirm your email for Openbuy');
    assert.ok(String(calls[0].body.text).endsWith(`Confirm my email: ${LINK}`));
  });

  it('throws on a refusal, with the status only', async () => {
    setEnv({ RESEND_API_KEY: 're_1' });
    stubFetch(() => new Response('{"message":"ada@example.com is invalid"}', { status: 422 }));
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK)), {
      message: 'Resend refused the email (HTTP 422)',
    });
  });
});

describe('sending with Cloudflare', () => {
  beforeEach(() =>
    setEnv({ MAILER_PROVIDER: 'cloudflare', CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1', RESEND_API_KEY: 're_1' }),
  );

  it('sends the verification email once, to Cloudflare only', async () => {
    const calls = stubFetch(() => cloudflareOk());
    await sendEmail(verificationEmail('ada@example.com', LINK), allow);
    assert.equal(calls.length, 1);
    const [call] = calls;
    assert.equal(call.url, CF_URL);
    assert.equal(call.init.method, 'POST');
    assert.equal(header(call, 'authorization'), 'Bearer cf_1');
    assert.equal(header(call, 'content-type'), 'application/json');
    assert.deepEqual(call.body.from, { address: 'no-reply@openbuy.dev', name: 'Openbuy' });
    assert.equal(call.body.to, 'ada@example.com');
    assert.equal(call.body.subject, 'Confirm your email for Openbuy');
    assert.match(String(call.body.text), /^Confirm that ada@example\.com is yours/);
    assert.ok(String(call.body.text).endsWith(`Confirm my email: ${LINK}`));
    assert.ok(String(call.body.html).includes(`href="${LINK.replaceAll('&', '&amp;')}"`));
    assert.ok(call.init.signal instanceof AbortSignal);
  });

  it('sends the password reset email', async () => {
    const calls = stubFetch(() => cloudflareOk());
    const resetLink = 'https://openbuy.dev/reset-password?token=xyz';
    await sendEmail(passwordResetEmail('ada@example.com', resetLink), allow);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.subject, 'Reset your Openbuy password');
    assert.match(String(calls[0].body.text), /\(ada@example\.com\)/);
    assert.ok(String(calls[0].body.text).endsWith(`Choose a new password: ${resetLink}`));
    assert.ok(String(calls[0].body.html).includes(`href="${resetLink}"`));
  });

  it('throws on a refusal with the status and error codes, not the message', async () => {
    const calls = stubFetch(() =>
      Response.json(
        { success: false, errors: [{ code: 10204, message: 'sender no-reply@openbuy.dev not configured' }], messages: [], result: null },
        { status: 403 },
      ),
    );
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), {
      message: 'Cloudflare refused the email (HTTP 403, code 10204)',
    });
    assert.equal(calls.length, 1, 'no retry and no fallback to Resend');
  });

  it('throws on a refusal whose body is not JSON', async () => {
    stubFetch(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), {
      message: 'Cloudflare refused the email (HTTP 502)',
    });
  });

  it('throws when a 200 says success: false', async () => {
    stubFetch(() => Response.json({ success: false, errors: [], messages: [], result: null }));
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), { message: 'Cloudflare did not accept the email' });
  });

  it('throws when the address bounced or is suppressed', async () => {
    stubFetch(() => cloudflareOk({ delivered: [], permanent_bounces: ['ada@example.com'] }));
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), /will not deliver to this address/);
    mock.restoreAll();
    stubFetch(() => cloudflareOk({ delivered: [], suppressed_recipients: ['ada@example.com'] }));
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), /will not deliver to this address/);
  });

  it('accepts a queued email', async () => {
    stubFetch(() => cloudflareOk({ delivered: [], queued: ['ada@example.com'] }));
    await sendEmail(verificationEmail('ada@example.com', LINK), allow);
  });

  it('names the provider when the network fails, without falling back', async () => {
    const calls = stubFetch(() => {
      throw new TypeError('fetch failed');
    });
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), (error: Error) => {
      assert.equal(error.message, 'Cloudflare could not be reached to send the email');
      assert.equal((error.cause as Error).message, 'fetch failed');
      return true;
    });
    assert.equal(calls.length, 1);
  });

  it('keeps a strange account ID inside the path', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = '../../zones?x=1';
    const calls = stubFetch(() => cloudflareOk());
    await sendEmail(verificationEmail('ada@example.com', LINK), allow);
    assert.equal(calls[0].url, 'https://api.cloudflare.com/client/v4/accounts/..%2F..%2Fzones%3Fx%3D1/email/sending/send');
  });

  it('prints instead of sending in development without credentials', async () => {
    setEnv({ MAILER_PROVIDER: 'cloudflare' });
    const calls = stubFetch(() => cloudflareOk());
    const info = mock.method(console, 'info', () => {});
    await sendEmail(passwordResetEmail('ada@example.com', 'https://openbuy.dev/reset-password?token=xyz'), allow);
    assert.equal(calls.length, 0);
    assert.equal(info.mock.callCount(), 1);
    assert.match(String(info.mock.calls[0].arguments[0]), /not sent: no CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN/);
  });

  it('sends nothing in production without credentials', async () => {
    setEnv({ MAILER_PROVIDER: 'cloudflare', NODE_ENV: 'production', RESEND_API_KEY: 're_1' });
    const calls = stubFetch(() => cloudflareOk());
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), allow), /not set/);
    assert.equal(calls.length, 0);
  });
});

describe('daily Cloudflare limit', () => {
  beforeEach(() =>
    setEnv({ MAILER_PROVIDER: 'cloudflare', CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1', RESEND_API_KEY: 're_1' }),
  );

  it('asks for one of the 20 daily sends before calling Cloudflare', async () => {
    assert.equal(CLOUDFLARE_DAILY_LIMIT, 20);
    const asked: number[] = [];
    const calls = stubFetch(() => cloudflareOk());
    const sentBy = await sendEmail(verificationEmail('ada@example.com', LINK), async (limit) => {
      asked.push(limit);
      assert.equal(calls.length, 0, 'reserved before sending');
      return true;
    });
    assert.deepEqual(asked, [20]);
    assert.equal(sentBy, 'cloudflare');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, CF_URL);
  });

  for (const [name, reserve] of [
    ['over the limit', async () => false],
    ['the count fails', async () => Promise.reject(new Error('relation "openbuy_rate_limit" does not exist'))],
    ['nothing counts', undefined],
  ] as [string, ReserveSend | undefined][]) {
    it(`sends once through Resend when ${name}`, async () => {
      mock.method(console, 'warn', () => {});
      const calls = stubFetch(() => Response.json({ id: 'e1' }));
      const sentBy = await sendEmail(passwordResetEmail('ada@example.com', 'https://openbuy.dev/reset-password?token=xyz'), reserve);
      assert.equal(sentBy, 'resend');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'https://api.resend.com/emails');
      assert.equal(calls[0].body.subject, 'Reset your Openbuy password');
    });
  }

  it('fails in production over the limit without a Resend key, sending nothing', async () => {
    setEnv({ MAILER_PROVIDER: 'cloudflare', CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1', NODE_ENV: 'production' });
    const calls = stubFetch(() => cloudflareOk());
    await assert.rejects(sendEmail(verificationEmail('ada@example.com', LINK), async () => false), /RESEND_API_KEY is not set/);
    assert.equal(calls.length, 0);
  });

  it('does not count Resend emails', async () => {
    setEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_EMAIL_API_TOKEN: 'cf_1' });
    stubFetch(() => Response.json({ id: 'e1' }));
    let asked = 0;
    assert.equal(await sendEmail(verificationEmail('ada@example.com', LINK), async () => ++asked > 0), 'resend');
    assert.equal(asked, 0);
  });
});

describe('shared quota ledger', () => {
  const LEDGER = { MAIL_QUOTA_URL: 'https://tfai-mail-quota.example.workers.dev/', MAIL_QUOTA_TOKEN: 'mq_1' };
  const stub = (respond: () => Response | Promise<Response>) => {
    const calls: Call[] = [];
    mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init, body: JSON.parse(String(init.body)) });
      return respond();
    });
    return calls;
  };

  it('reserves one email for openbuy', async () => {
    const calls = stub(() => Response.json({ reserved: true, used: 12, cap: 2000, window_days: 31 }));
    assert.equal(await reserveOnLedger(LEDGER), true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://tfai-mail-quota.example.workers.dev/reserve');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(header(calls[0], 'authorization'), 'Bearer mq_1');
    assert.deepEqual(calls[0].body, { app: 'openbuy' });
    assert.ok(calls[0].init.signal instanceof AbortSignal);
  });

  for (const [name, respond] of [
    ['the cap is reached', () => Response.json({ reserved: false, used: 2000, cap: 2000 })],
    ['the token is refused', () => Response.json({ error: 'unauthorized' }, { status: 401 })],
    ['a 201 says reserved', () => Response.json({ reserved: true }, { status: 201 })],
    ['reserved is not exactly true', () => Response.json({ reserved: 'true' })],
    ['the body is not JSON', () => new Response('ok')],
    ['the network fails', () => Promise.reject(new TypeError('fetch failed'))],
  ] as [string, () => Response | Promise<Response>][]) {
    it(`reserves nothing when ${name}`, async () => {
      const calls = stub(respond);
      assert.equal(await reserveOnLedger(LEDGER), false);
      assert.equal(calls.length, 1, 'never retried');
    });
  }

  it('reserves nothing, without a request, when not configured', async () => {
    const calls = stub(() => Response.json({ reserved: true }));
    assert.equal(await reserveOnLedger({ MAIL_QUOTA_URL: LEDGER.MAIL_QUOTA_URL }), false);
    assert.equal(await reserveOnLedger({ MAIL_QUOTA_TOKEN: 'mq_1' }), false);
    assert.equal(calls.length, 0);
  });
});

describe('HTML escaping', () => {
  it('escapes the text, the label and the link', () => {
    const out = html({
      to: 'x@example.com',
      subject: 's',
      text: `Hi <script>alert("x")</script> & 'you'\nline two\n\nnext`,
      action: { label: '<b>Go</b>', url: 'https://openbuy.dev/a?b=1&c="><img src=x onerror=alert(1)>' },
    });
    assert.ok(!out.includes('<script>'));
    assert.ok(!out.includes('<img'));
    assert.ok(!out.includes('<b>Go'));
    assert.ok(out.includes('Hi &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;you&#39;<br>line two</p>'));
    assert.ok(out.includes('<p style="margin:0 0 16px">next</p>'));
    assert.ok(out.includes('href="https://openbuy.dev/a?b=1&amp;c=&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"'));
    assert.ok(out.includes('>&lt;b&gt;Go&lt;/b&gt;</a>'));
  });

  it('escapes an address in the verification email', () => {
    const out = html(verificationEmail('"><img src=x>@example.com', LINK));
    assert.ok(!out.includes('<img'));
    assert.ok(out.includes('Confirm that &quot;&gt;&lt;img src=x&gt;@example.com is yours'));
  });
});
