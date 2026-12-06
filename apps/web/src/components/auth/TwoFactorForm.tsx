'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Checkbox } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { AuthCard } from './AuthCard';
import { afterLoginPath } from './useRedirect';
import { linkStyles } from './linkStyles';

/** The second step of logging in, for accounts with two-factor login. */
export function TwoFactorForm() {
  const router = useRouter();
  const [backup, setBackup] = useState(false);

  return (
    <AuthCard
      key={backup ? 'backup' : 'app'}
      title="Two-factor login"
      subtitle={backup ? 'Enter one of your backup codes. Each works once.' : 'Enter the 6-digit code from your authenticator app.'}
      fields={[
        backup
          ? { label: 'Backup code', name: 'code', autoComplete: 'off', autoFocus: true, spellCheck: false }
          : { label: 'Code', name: 'code', inputMode: 'numeric', autoComplete: 'one-time-code', autoFocus: true, pattern: '[0-9 ]*', maxLength: 7 },
      ]}
      extra={<Checkbox name="trust" label="Trust this device for 30 days" hint="Don’t tick it on a shared computer." />}
      submitLabel="Verify"
      onSubmit={async ({ code = '', trust }) => {
        const trustDevice = trust === 'on';
        const { error } = backup
          ? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice })
          : await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, ''), trustDevice });
        if (error?.status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
        if (error?.status === 401 && /expired|session/i.test(error.message ?? '')) {
          throw new Error('This step timed out. Log in again.');
        }
        if (error) throw new Error(error.message ?? 'That code is not right.');
        router.push(afterLoginPath());
        router.refresh();
      }}
      footer={
        <Button variant="ghost" size="sm" onClick={() => setBackup((value) => !value)} xstyle={linkStyles.link}>
          {backup ? 'Use the authenticator app' : 'Use a backup code instead'}
        </Button>
      }
    />
  );
}
