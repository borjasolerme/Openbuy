'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import type { AgentLimitsInput, PolicyInput } from '@openbuy/merchant';
import { Badge, Button, Card, Field, Stack, Text } from '@/components/ui';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { useAccount } from './AccountContext';
import type { PolicyView, PreviewRow } from '@/lib/policy-preview';
import { formatEur } from '@/lib/products';
import { colors, fontSizes, radii, space } from '@/styles/tokens.stylex';

type Limits = AgentLimitsInput;
type AgentRule = { name: string; limits: Limits | 'block' };

const toMinor = (major: string) => Math.round(Number(major) * 100);

/** The SDK's validation messages name fields in code; say them the way this screen labels them. */
function friendly(message: string): string {
  const where = /policy\.agents\[/.test(message)
    ? 'In a rule for one agent'
    : /policy\.unknown/.test(message)
      ? 'For unknown agents'
      : 'For verified agents';
  if (/autoApproveMax cannot be above blockAbove/.test(message)) {
    return `${where}: “Pay at once up to” cannot be higher than “Block purchases above”.`;
  }
  if (/must be a non-negative integer/.test(message)) return `${where}: amounts must be zero or more.`;
  if (/currencies/.test(message)) return 'Currencies must be three-letter codes, like EUR or USD.';
  if (/version/.test(message)) return 'The policy version cannot be empty.';
  if (/must be a positive number/.test(message)) return 'Times and attempt counts must be above zero.';
  return message;
}
const toMajor = (minor: number) => String(minor / 100);

/** A euro amount. With `onToggle` it is a guardrail that can be switched off (value `null`). */
function Amount({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: number | null | undefined;
  /** Shown when an optional guardrail is switched back on. Omit for a required amount. */
  fallback?: number;
  onChange: (value: number | null) => void;
}) {
  const optional = fallback !== undefined;
  const on = value !== null && value !== undefined;
  return (
    <div {...stylex.props(styles.row)}>
      {optional ? (
        <label {...stylex.props(styles.check)}>
          <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked ? (fallback ?? 0) : null)} />
          {label}
        </label>
      ) : (
        <Text as="span" size="sm">
          {label}
        </Text>
      )}
      {on ? (
        <span {...stylex.props(styles.money)}>
          €
          <input
            type="number"
            min={0}
            step="1"
            inputMode="decimal"
            aria-label={`${label}, in euros`}
            value={toMajor(value)}
            onChange={(event) => onChange(toMinor(event.target.value))}
            {...stylex.props(styles.input)}
          />
        </span>
      ) : (
        <Text as="span" size="sm" tone="tertiary">
          Off
        </Text>
      )}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label {...stylex.props(styles.check)}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card variant="solid">
      <Stack gap="md">
        <Stack gap="xxs">
          <Text weight="medium">{title}</Text>
          {hint ? (
            <Text size="sm" tone="secondary">
              {hint}
            </Text>
          ) : null}
        </Stack>
        {children}
      </Stack>
    </Card>
  );
}

/** Limit fields shared by verified agents, unknown agents and per-agent rules. */
function LimitFields({ limits, onChange, askAlways }: { limits: Limits; onChange: (limits: Limits) => void; askAlways: boolean }) {
  const set = (patch: Limits) => onChange({ ...limits, ...patch });
  return (
    <Stack gap="sm">
      {askAlways ? null : (
        <>
          <Amount label="Pay at once up to" value={limits.autoApproveMax ?? 0} onChange={(v) => set({ autoApproveMax: v ?? 0 })} />
          <Check label="Ask the person for every purchase" checked={limits.alwaysAsk ?? false} onChange={(v) => set({ alwaysAsk: v })} />
        </>
      )}
      <Amount label="Block purchases above" value={limits.blockAbove} fallback={50_000} onChange={(v) => set({ blockAbove: v })} />
      <Amount label="Monthly limit" value={limits.monthlyLimit} fallback={100_000} onChange={(v) => set({ monthlyLimit: v })} />
      <Amount label="Daily limit" value={limits.dailyLimit} fallback={50_000} onChange={(v) => set({ dailyLimit: v })} />
    </Stack>
  );
}

function Preview({ rows }: { rows: PreviewRow[] }) {
  return (
    <table {...stylex.props(styles.table)}>
      <thead>
        <tr>
          <th {...stylex.props(styles.cell, styles.head)}>Price</th>
          <th {...stylex.props(styles.cell, styles.head)}>Verified agent</th>
          <th {...stylex.props(styles.cell, styles.head)}>Unknown agent</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.amount}>
            <td {...stylex.props(styles.cell)}>{formatEur(row.amount)}</td>
            <td {...stylex.props(styles.cell)}>
              <Badge tone={row.verified.tone}>{row.verified.label}</Badge>
            </td>
            <td {...stylex.props(styles.cell)}>
              <Badge tone={row.unknown.tone}>{row.unknown.label}</Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The store's guardrails: change, add or remove them, see what they do, save
 * them to the running store, and copy the SDK code that sets the same policy.
 */
export function GuardrailsEditor() {
  const { headers } = useAccount();
  const [draft, setDraft] = useState<PolicyInput | null>(null);
  const [view, setView] = useState<PolicyView | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const previewRequest = useRef(0);

  // Load the account's guardrails, filled in with the defaults for anything not set.
  useEffect(() => {
    void (async () => {
      const stored = await (await fetch('/api/v1/policy', { headers })).json();
      const loaded = (await (
        await fetch('/api/v1/policy/preview', { method: 'POST', headers, body: JSON.stringify(stored) })
      ).json()) as PolicyView;
      setView(loaded);
      setDraft(loaded.policy);
      setSaved(JSON.stringify(loaded.policy));
    })();
  }, [headers]);

  // Re-check the draft and refresh its code and preview shortly after each change.
  useEffect(() => {
    if (!draft) return;
    const request = ++previewRequest.current;
    const timer = setTimeout(async () => {
      const response = await fetch('/api/v1/policy/preview', { method: 'POST', headers, body: JSON.stringify(draft) });
      const body = (await response.json()) as PolicyView & { error?: { message: string } };
      if (request !== previewRequest.current) return; // a newer edit is already being checked
      if (response.ok) {
        setView(body);
        setError(null);
      } else {
        setError(friendly(body.error?.message ?? 'These guardrails are not valid'));
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [draft, headers]);

  if (!draft || !view) {
    return (
      <Text size="sm" tone="tertiary">
        Loading…
      </Text>
    );
  }

  const update = (patch: PolicyInput) => {
    setDraft({ ...draft, ...patch });
    setStatus('');
  };
  const verified = draft.verified ?? {};
  const unknown = draft.unknown ?? {};
  const agents: AgentRule[] = Object.entries(draft.agents ?? {}).map(([name, limits]) => ({ name, limits }));
  const setAgents = (next: AgentRule[]) => update({ agents: Object.fromEntries(next.map((a) => [a.name, a.limits])) });
  const rateLimit = draft.rateLimit === false ? null : (draft.rateLimit ?? {});
  const dirty = JSON.stringify(draft) !== saved;

  async function save(policy: PolicyInput) {
    const response = await fetch('/api/v1/policy', { method: 'PUT', headers, body: JSON.stringify(policy) });
    const body = (await response.json()) as PolicyView & { error?: { message: string } };
    if (!response.ok) {
      setError(friendly(body.error?.message ?? 'Could not save'));
      return;
    }
    setView(body);
    setDraft(body.policy);
    setSaved(JSON.stringify(body.policy));
    setError(null);
    setStatus('Saved to your account. Every store using your API key picks it up at its next refresh: within a minute, or 2 seconds for the demo store.');
  }

  return (
    <Stack gap="lg">
      <Text tone="secondary">
        Change, add or remove your guardrails. They are saved to your account, and every store that uses the SDK with
        your API key applies them, with no deploy. The code at the bottom is the same policy, if you prefer to keep it
        in your repository instead.
      </Text>

      <Group title="Verified agents" hint="Agents whose signature checks out.">
        <LimitFields limits={verified} askAlways={false} onChange={(limits) => update({ verified: limits })} />
      </Group>

      <Group title="Unknown agents" hint="Agents that send no signature, like Claude today. The person is always asked.">
        <Check
          label="Refuse unsigned agents at checkout"
          checked={unknown === 'block'}
          onChange={(block) => update({ unknown: block ? 'block' : { autoApproveMax: 0, blockAbove: 30_000, monthlyLimit: 30_000 } })}
        />
        {unknown === 'block' ? null : (
          <LimitFields limits={unknown} askAlways onChange={(limits) => update({ unknown: { ...limits, autoApproveMax: 0 } })} />
        )}
      </Group>

      <Group title="Rules for one agent" hint="Different limits for a named agent, or block it. Use the agent’s name, e.g. “Demo agent”.">
        {agents.map((agent, index) => (
          <Stack key={index} gap="sm" xstyle={styles.agent}>
            <Field
              label="Agent name"
              value={agent.name}
              onChange={(event) => setAgents(agents.map((a, i) => (i === index ? { ...a, name: event.target.value } : a)))}
            />
            <Check
              label="Block this agent"
              checked={agent.limits === 'block'}
              onChange={(block) =>
                setAgents(agents.map((a, i) => (i === index ? { ...a, limits: block ? 'block' : { ...verified } } : a)))
              }
            />
            {agent.limits === 'block' ? null : (
              <LimitFields
                limits={agent.limits}
                askAlways={false}
                onChange={(limits) => setAgents(agents.map((a, i) => (i === index ? { ...a, limits } : a)))}
              />
            )}
            <div>
              <Button variant="ghost" size="sm" onClick={() => setAgents(agents.filter((_, i) => i !== index))}>
                Remove this rule
              </Button>
            </div>
          </Stack>
        ))}
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAgents([...agents, { name: agents.length === 0 ? 'Demo agent' : '', limits: { ...verified } }])}
          >
            Add a rule for an agent
          </Button>
        </div>
      </Group>

      <Group title="Rate limit" hint="Too many checkout attempts in a short time block the client (429).">
        <Check
          label="Limit checkout attempts"
          checked={rateLimit !== null}
          onChange={(on) => update({ rateLimit: on ? { max: 5, windowMs: 10_000, blockMs: 60_000 } : false })}
        />
        {rateLimit === null ? null : (
          <div {...stylex.props(styles.grid)}>
            <Field
              label="Attempts allowed"
              type="number"
              min={1}
              value={rateLimit.max ?? 5}
              onChange={(event) => update({ rateLimit: { ...rateLimit, max: Number(event.target.value) } })}
            />
            <Field
              label="Within (seconds)"
              type="number"
              min={1}
              value={(rateLimit.windowMs ?? 10_000) / 1000}
              onChange={(event) => update({ rateLimit: { ...rateLimit, windowMs: Number(event.target.value) * 1000 } })}
            />
            <Field
              label="Then block for (seconds)"
              type="number"
              min={1}
              value={(rateLimit.blockMs ?? 60_000) / 1000}
              onChange={(event) => update({ rateLimit: { ...rateLimit, blockMs: Number(event.target.value) * 1000 } })}
            />
          </div>
        )}
      </Group>

      <Group title="Other guardrails">
        <div {...stylex.props(styles.grid)}>
          <Field
            label="Minutes the person has to answer"
            hint="After that the agent gets 402."
            type="number"
            min={1}
            value={(draft.approvalTimeoutMs ?? 600_000) / 60_000}
            onChange={(event) => update({ approvalTimeoutMs: Number(event.target.value) * 60_000 })}
          />
          <Field
            label="Currencies accepted"
            hint="Comma-separated codes. Empty accepts any."
            value={draft.currencies === 'any' || !draft.currencies ? '' : draft.currencies.join(', ')}
            onChange={(event) => {
              const codes = event.target.value.split(',').map((code) => code.trim().toUpperCase()).filter(Boolean);
              update({ currencies: codes.length === 0 ? 'any' : codes });
            }}
          />
          <Field
            label="Policy version"
            hint="Written on every decision and receipt."
            value={draft.version ?? ''}
            onChange={(event) => update({ version: event.target.value })}
          />
        </div>
        <Check
          label="Keep the catalogue and cart open for a fake or expired signature (checkout still gets 401)"
          checked={(draft.badSignatureWhileBrowsing ?? 'allow') === 'allow'}
          onChange={(open) => update({ badSignatureWhileBrowsing: open ? 'allow' : 'reject' })}
        />
      </Group>

      <Stack gap="xs">
        <Stack direction="row" gap="sm" align="center" wrap>
          <Button disabled={!dirty || error !== null} onClick={() => void save(draft)}>
            Save guardrails
          </Button>
          <Button variant="secondary" onClick={() => void save({})}>
            Reset to defaults
          </Button>
          {dirty && !error ? (
            <Text as="span" size="sm" tone="secondary">
              Unsaved changes
            </Text>
          ) : null}
        </Stack>
        <Text size="sm" tone={error ? 'danger' : 'secondary'} role="status" aria-live="polite">
          {error ?? status}
        </Text>
      </Stack>

      <Group
        title="What these guardrails do"
        hint={
          error
            ? 'Fix the problem above to update this.'
            : `Worked out by the SDK from the guardrails ${dirty ? 'as edited, not saved yet' : 'above'}, for a first purchase this month. It doesn’t include rules for one agent, money already spent, or mandates.`
        }
      >
        <Preview rows={view.preview} />
      </Group>

      <Group
        title="The same guardrails in code"
        hint="Optional. Pass it as `policy` when you create the client: it applies until your account's guardrails are first read, or always if you don't connect an account."
      >
        <CodeBlock label="Generated policy code">{view.code}</CodeBlock>
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(view.code).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy code'}
          </Button>
        </div>
      </Group>
    </Stack>
  );
}

const styles = stylex.create({
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: '36px',
  },
  check: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    fontSize: fontSizes.sm,
    cursor: 'pointer',
  },
  money: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xxs,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
  },
  input: {
    width: '112px',
    height: '36px',
    paddingInline: space.sm,
    fontSize: fontSizes.sm,
    textAlign: 'end',
    color: colors.text,
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', '@media (min-width: 640px)': '1fr 1fr 1fr' },
    gap: space.md,
  },
  agent: {
    paddingTop: space.md,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  cell: {
    paddingBlock: space.xs,
    paddingInlineEnd: space.md,
    textAlign: 'start',
    fontSize: fontSizes.sm,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  head: {
    borderTopWidth: 0,
    fontWeight: 500,
    color: colors.textSecondary,
  },
});
