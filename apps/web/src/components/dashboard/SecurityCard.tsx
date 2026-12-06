'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import QRCode from 'qrcode';
import { Badge, Button, Card, Code, Field, Stack, Text } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { MIN_PASSWORD_LENGTH } from '@/lib/password';
import { colors, fonts, fontSizes, radii, space } from '@/styles/tokens.stylex';
import { CardTitle } from './CardTitle';

/** Settings → Security: the password, and two-factor login with an authenticator app. */
export function SecurityCard() {
  const { data: session, refetch } = authClient.useSession();
  const user = session?.user;

  return (
    <Card>
      <Stack gap="lg">
        <CardTitle title="Security" hint="How you log in to this dashboard." />
        {user ? (
          <>
            <Stack direction="row" gap="xs" align="center" wrap>
              <Text size="sm">{user.email}</Text>
              <Badge tone={user.emailVerified ? 'success' : 'warning'}>{user.emailVerified ? 'Confirmed' : 'Not confirmed'}</Badge>
            </Stack>
            <TwoFactor enabled={Boolean(user.twoFactorEnabled)} onChange={() => void refetch()} />
            <ChangePassword />
          </>
        ) : (
          <Text size="sm" tone="tertiary">
            Loading…
          </Text>
        )}
      </Stack>
    </Card>
  );
}

type Step =
  | { name: 'idle' }
  | { name: 'password'; action: 'enable' | 'disable' | 'codes' }
  | { name: 'scan'; uri: string; qr: string; secret: string; backupCodes: string[] }
  | { name: 'codes'; backupCodes: string[] };

function TwoFactor({ enabled, onChange }: { enabled: boolean; onChange: () => void }) {
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(work: () => Promise<void>) {
    setError(null);
    setPending(true);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  const withPassword = (action: 'enable' | 'disable' | 'codes') => (password: string) =>
    run(async () => {
      if (action === 'enable') {
        const { data, error: failed } = await authClient.twoFactor.enable({ password });
        if (failed || !data || !('totpURI' in data)) throw new Error(failed?.status === 400 ? 'That password is not right.' : (failed?.message ?? 'Could not start the setup.'));
        const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 192 });
        const secret = new URL(data.totpURI).searchParams.get('secret') ?? '';
        setStep({ name: 'scan', uri: data.totpURI, qr, secret, backupCodes: data.backupCodes });
      } else if (action === 'disable') {
        const { error: failed } = await authClient.twoFactor.disable({ password });
        if (failed) throw new Error(failed.status === 400 ? 'That password is not right.' : (failed.message ?? 'Could not turn it off.'));
        setStep({ name: 'idle' });
        onChange();
      } else {
        const { data, error: failed } = await authClient.twoFactor.generateBackupCodes({ password });
        if (failed || !data) throw new Error(failed?.status === 400 ? 'That password is not right.' : (failed?.message ?? 'Could not make new codes.'));
        setStep({ name: 'codes', backupCodes: data.backupCodes });
      }
    });

  const verify = (code: string, backupCodes: string[]) =>
    run(async () => {
      const { error: failed } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, '') });
      if (failed) throw new Error('That code is not right. Check the time on your phone and try the newest code.');
      setStep({ name: 'codes', backupCodes });
      onChange();
    });

  return (
    <Stack gap="sm">
      <Stack direction="row" gap="xs" align="center" wrap>
        <Text size="sm" weight="medium">
          Two-factor login
        </Text>
        <Badge tone={enabled ? 'success' : 'neutral'}>{enabled ? 'On' : 'Off'}</Badge>
      </Stack>
      <Text size="sm" tone="secondary">
        After your password, a 6-digit code from an authenticator app (1Password, Google Authenticator, Authy). Someone
        with your password still can’t log in.
      </Text>

      {step.name === 'idle' ? (
        <Stack direction="row" gap="xs" wrap>
          {enabled ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setStep({ name: 'password', action: 'codes' })}>
                New backup codes
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setStep({ name: 'password', action: 'disable' })}>
                Turn off
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => setStep({ name: 'password', action: 'enable' })}>
              Turn on
            </Button>
          )}
        </Stack>
      ) : null}

      {step.name === 'password' ? (
        <PasswordPrompt
          label={step.action === 'enable' ? 'Continue' : step.action === 'disable' ? 'Turn off' : 'Make new codes'}
          note={step.action === 'codes' ? 'Your old backup codes stop working.' : undefined}
          pending={pending}
          onSubmit={withPassword(step.action)}
          onCancel={() => setStep({ name: 'idle' })}
        />
      ) : null}

      {step.name === 'scan' ? (
        <Stack gap="sm">
          <Text size="sm">1. Scan this with your authenticator app, or type the key in it.</Text>
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL */}
          <img src={step.qr} width={192} height={192} alt="QR code for your authenticator app" {...stylex.props(styles.qr)} />
          <Code xstyle={styles.secret}>{step.secret.replace(/(.{4})/g, '$1 ').trim()}</Code>
          <Text size="sm">2. Enter the 6-digit code it shows.</Text>
          <CodePrompt pending={pending} onSubmit={(code) => verify(code, step.backupCodes)} onCancel={() => setStep({ name: 'idle' })} />
        </Stack>
      ) : null}

      {step.name === 'codes' ? <BackupCodes codes={step.backupCodes} onDone={() => setStep({ name: 'idle' })} /> : null}

      {error ? (
        <Text size="sm" tone="danger" role="alert">
          {error}
        </Text>
      ) : null}
    </Stack>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = codes.join('\n');
  return (
    <Stack gap="sm">
      <Text size="sm" tone="success" role="status">
        Two-factor login is on. Save these backup codes somewhere safe: each logs you in once if you lose your phone. They
        are not shown again.
      </Text>
      <pre {...stylex.props(styles.codes)}>{text}</pre>
      <Stack direction="row" gap="xs" wrap>
        <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(text)}>
          Copy
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([`Openbuy backup codes\n\n${text}\n`], { type: 'text/plain' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'openbuy-backup-codes.txt';
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          Download
        </Button>
        <Button size="sm" onClick={onDone}>
          I saved them
        </Button>
      </Stack>
    </Stack>
  );
}

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current') ?? '');
    const next = String(form.get('next') ?? '');
    if (next.length < MIN_PASSWORD_LENGTH) return setMessage({ text: `The new password needs at least ${MIN_PASSWORD_LENGTH} characters.`, error: true });
    if (next !== String(form.get('confirm') ?? '')) return setMessage({ text: 'The new passwords do not match.', error: true });
    setPending(true);
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setPending(false);
    if (error) return setMessage({ text: error.status === 400 && !error.message?.includes('breach') ? 'The current password is not right.' : (error.message ?? 'Could not change it.'), error: true });
    setOpen(false);
    setMessage({ text: 'Password changed. Your other sessions were logged out.' });
  }

  return (
    <Stack gap="sm">
      <Text size="sm" weight="medium">
        Password
      </Text>
      {open ? (
        <form onSubmit={(event) => void submit(event)} {...stylex.props(styles.form)}>
          <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
          <Field label="New password" name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} required />
          <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required />
          <Stack direction="row" gap="xs">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? 'Saving…' : 'Change password'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </Stack>
        </form>
      ) : (
        <Button variant="secondary" size="sm" xstyle={styles.start} onClick={() => (setOpen(true), setMessage(null))}>
          Change password
        </Button>
      )}
      {message ? (
        <Text size="sm" tone={message.error ? 'danger' : 'success'} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </Text>
      ) : null}
    </Stack>
  );
}

function PasswordPrompt({ label, note, pending, onSubmit, onCancel }: { label: string; note?: string; pending: boolean; onSubmit: (password: string) => void; onCancel: () => void }) {
  return (
    <InlineForm onSubmit={(form) => onSubmit(String(form.get('password') ?? ''))} pending={pending} label={label} onCancel={onCancel}>
      <Field label="Your password" name="password" type="password" autoComplete="current-password" autoFocus required hint={note} />
    </InlineForm>
  );
}

function CodePrompt({ pending, onSubmit, onCancel }: { pending: boolean; onSubmit: (code: string) => void; onCancel: () => void }) {
  return (
    <InlineForm onSubmit={(form) => onSubmit(String(form.get('code') ?? ''))} pending={pending} label="Turn on" onCancel={onCancel}>
      <Field label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} autoFocus required />
    </InlineForm>
  );
}

function InlineForm({ children, label, pending, onSubmit, onCancel }: { children: ReactNode; label: string; pending: boolean; onSubmit: (form: FormData) => void; onCancel: () => void }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(new FormData(event.currentTarget));
      }}
      {...stylex.props(styles.form)}
    >
      {children}
      <Stack direction="row" gap="xs">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Please wait…' : label}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </Stack>
    </form>
  );
}

const styles = stylex.create({
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    maxWidth: '360px',
  },
  qr: {
    borderRadius: radii.md,
    backgroundColor: '#ffffff',
  },
  secret: {
    alignSelf: 'flex-start',
    overflowWrap: 'anywhere',
  },
  codes: {
    margin: 0,
    paddingBlock: space.sm,
    paddingInline: space.md,
    fontFamily: fonts.mono,
    fontSize: fontSizes.sm,
    lineHeight: 1.7,
    columns: 2,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  start: {
    alignSelf: 'flex-start',
  },
});
