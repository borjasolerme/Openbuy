'use client';

import { useEffect, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Card, Code, Field, Heading, Stack, Text } from '@/components/ui';
import { CITIES } from '@/lib/cities';
import { MERCHANT } from '@/lib/products';
import type { ConnectionStatus, StoreProfile } from '@/lib/platform';
import { colors, fontSizes, fontWeights, media, radii, sizes, space } from '@/styles/tokens.stylex';
import { useAccount } from './AccountContext';

const CONNECTED_WITHIN_MS = 3 * 60_000; // the SDK reads the guardrails every minute
const DEFAULT_CITY = 'Dublin';

interface AccountView {
  id: string;
  email: string;
  createdAt: string;
  profile: StoreProfile;
  connection: ConnectionStatus;
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function ago(iso: string | undefined, now: number): string {
  if (!iso) return 'Never';
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  if (seconds > -60) return relative.format(seconds, 'second');
  if (seconds > -3600) return relative.format(Math.round(seconds / 60), 'minute');
  return relative.format(Math.round(seconds / 3600), 'hour');
}

/** Account, store profile (read by the SDK), API key and whether the store's SDK is connected. */
export function Settings() {
  const { headers } = useAccount();
  const [info, setInfo] = useState<AccountView | null>(null);
  const [now, setNow] = useState(0);

  // Load, then refresh the connection status while the tab is open.
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      const response = await fetch('/api/v1/account', { headers, cache: 'no-store' }).catch(() => null);
      if (response?.ok && !stopped) {
        setInfo((await response.json()) as AccountView);
        setNow(Date.now());
      }
    };
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [headers]);

  if (!info) {
    return (
      <Text size="sm" tone="tertiary">
        Loading settings…
      </Text>
    );
  }

  return (
    // Two independent columns, so a tall card doesn't leave a hole beside it.
    <div {...stylex.props(styles.grid)}>
      <div {...stylex.props(styles.column)}>
        <StoreCard />
        <Card>
          <Stack gap="md">
            <CardTitle title="Account" />
            <dl {...stylex.props(styles.rows)}>
              <Row label="Account ID">
                <Code>{info.id}</Code>
              </Row>
              <Row label="Email">{info.email}</Row>
              <Row label="Created">{new Date(info.createdAt).toLocaleDateString()}</Row>
            </dl>
          </Stack>
        </Card>
      </div>
      <div {...stylex.props(styles.column)}>
        <ConnectionCard connection={info.connection} now={now} />
        <KeyCard />
      </div>
    </div>
  );
}

function StoreCard() {
  const { headers, profile, update } = useAccount();
  const [storeName, setStoreName] = useState(profile.storeName ?? '');
  const [city, setCity] = useState(profile.city ?? DEFAULT_CITY);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function save() {
    setMessage(null);
    const response = await fetch('/api/v1/account', { method: 'PUT', headers, body: JSON.stringify({ storeName, city }) });
    const body = (await response.json()) as { profile?: StoreProfile; error?: { message: string } };
    if (!response.ok || !body.profile) return setMessage({ text: body.error?.message ?? 'Could not save', error: true });
    update({ profile: body.profile });
    setMessage({ text: 'Saved. Your store’s SDK picks it up within a minute.' });
  }

  return (
    <Card>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        {...stylex.props(styles.form)}
      >
        <CardTitle title="Store" hint="The SDK reads it with your guardrails, so you don’t need to deploy." />
        <Field
          label="Store name"
          name="storeName"
          value={storeName}
          maxLength={60}
          placeholder={MERCHANT}
          hint="Shown in the person’s approval request and on receipts. Left empty, the name in your code is used."
          onChange={(event) => setStoreName(event.target.value)}
        />
        <div {...stylex.props(styles.field)}>
          <label htmlFor="settings-city" {...stylex.props(styles.label)}>
            Location
          </label>
          <select id="settings-city" value={city} onChange={(event) => setCity(event.target.value)} {...stylex.props(styles.select)}>
            {CITIES.map((c) => (
              <option key={c.city} value={c.city}>
                {c.city}
              </option>
            ))}
          </select>
          <Text size="xs" tone="tertiary">
            Where your store sits on the globe.
          </Text>
        </div>
        <Stack direction="row" gap="sm" align="center" wrap>
          <Button type="submit">Save</Button>
          {message ? (
            <Text size="sm" tone={message.error ? 'danger' : 'success'} role="status">
              {message.text}
            </Text>
          ) : null}
        </Stack>
      </form>
    </Card>
  );
}

function KeyCard() {
  const { apiKey, headers, update } = useAccount();
  const [shown, setShown] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [rotated, setRotated] = useState(false);

  async function rotate() {
    setConfirming(false);
    const response = await fetch('/api/v1/account/key', { method: 'POST', headers });
    if (!response.ok) return;
    update({ apiKey: ((await response.json()) as { apiKey: string }).apiKey });
    setShown(true);
    setRotated(true);
  }

  return (
    <Card>
      <Stack gap="md">
        <CardTitle title="API key" hint="Your store’s server sends it to Openbuy. Never put it in browser code." />
        <Code xstyle={styles.key}>{shown ? apiKey : `${apiKey.slice(0, 12)}${'•'.repeat(16)}`}</Code>
        <Stack direction="row" gap="xs" wrap>
          <Button variant="secondary" size="sm" onClick={() => setShown((value) => !value)}>
            {shown ? 'Hide' : 'Show'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(apiKey)}>
            Copy
          </Button>
          {confirming ? (
            <>
              <Button size="sm" onClick={() => void rotate()}>
                Yes, rotate now
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
              Rotate key
            </Button>
          )}
        </Stack>
        {confirming ? (
          <Text size="sm" tone="danger" role="alert">
            The current key stops working at once. Your store needs the new one in OPENBUY_API_KEY.
          </Text>
        ) : rotated ? (
          <Text size="sm" tone="success" role="status">
            New key active. Put it in your store’s OPENBUY_API_KEY: the old one no longer works.
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}

function ConnectionCard({ connection, now }: { connection: ConnectionStatus; now: number }) {
  const lastSeen = Math.max(Date.parse(connection.lastPolicyReadAt ?? '') || 0, Date.parse(connection.lastEventAt ?? '') || 0);
  const connected = lastSeen > 0 && now - lastSeen < CONNECTED_WITHIN_MS;
  return (
    <Card>
      <Stack gap="md">
        <Stack direction="row" justify="between" align="start" gap="sm">
          <CardTitle title="SDK connection" />
          <Badge tone={connected ? 'success' : 'neutral'} dot>
            {connected ? 'Connected' : lastSeen ? 'Not seen recently' : 'Not connected yet'}
          </Badge>
        </Stack>
        <dl {...stylex.props(styles.rows)}>
          <Row label="Guardrails read">{ago(connection.lastPolicyReadAt, now)}</Row>
          <Row label="Last decision">{ago(connection.lastEventAt, now)}</Row>
        </dl>
        <Text size="xs" tone="tertiary">
          The SDK reads your guardrails every minute and reports each decision. Not connected? Check the SDK tab.
        </Text>
      </Stack>
    </Card>
  );
}

function CardTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <Stack gap="xxs">
      <Heading level={2} size="sm">
        {title}
      </Heading>
      {hint ? (
        <Text size="sm" tone="secondary">
          {hint}
        </Text>
      ) : null}
    </Stack>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div {...stylex.props(styles.row)}>
      <dt {...stylex.props(styles.dt)}>{label}</dt>
      <dd {...stylex.props(styles.dd)}>{children}</dd>
    </div>
  );
}

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.lg]: '1fr 1fr' },
    gap: space.lg,
    alignItems: 'start',
  },
  column: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    minWidth: 0,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
  },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    color: colors.text,
  },
  select: {
    height: sizes.controlLg,
    paddingInline: space.sm,
    fontFamily: 'inherit',
    fontSize: fontSizes.md,
    color: colors.text,
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: { default: colors.border, ':hover': colors.borderStrong, ':focus': colors.borderFocus },
    borderRadius: radii.lg,
    outlineStyle: 'none',
  },
  key: {
    alignSelf: 'flex-start',
    overflowWrap: 'anywhere',
  },
  rows: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
  },
  row: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.sm]: '140px 1fr' },
    gap: { default: '2px', [media.sm]: space.md },
    alignItems: 'baseline',
  },
  dt: {
    fontSize: fontSizes.label,
    color: colors.textSecondary,
  },
  dd: {
    minWidth: 0,
    fontSize: fontSizes.sm,
    color: colors.textStrong,
    overflowWrap: 'anywhere',
  },
});
