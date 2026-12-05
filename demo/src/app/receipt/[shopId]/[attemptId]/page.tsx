'use client';

import { use, useEffect, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import type { PurchaseConfirmation } from '@openbuy/merchant';
import { SiteHeader } from '@/components/showcase/SiteHeader';
import { Badge, Button, Card, Code, Container, Heading, Stack, Text } from '@/components/ui';
import { colors, fontSizes, media, space } from '@/styles/tokens.stylex';

type ReceiptView = { confirmation: PurchaseConfirmation; evidence: unknown; signature_valid: boolean };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });

// A purchase's receipt, for the person who bought: opened from the link the agent gives them.
export default function ReceiptPage({ params }: { params: Promise<{ shopId: string; attemptId: string }> }) {
  const { shopId, attemptId } = use(params);
  const api = `/api/shops/${encodeURIComponent(shopId)}/receipts/${encodeURIComponent(attemptId)}`;
  const [view, setView] = useState<ReceiptView | 'missing' | null>(null);

  useEffect(() => {
    void fetch(api)
      .then(async (r): Promise<ReceiptView | 'missing'> => (r.ok ? ((await r.json()) as ReceiptView) : 'missing'))
      .then(setView)
      .catch(() => setView('missing'));
  }, [api]);

  function download(receipt: ReceiptView) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(receipt.evidence, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `receipt-${receipt.confirmation.reference}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <SiteHeader />
      <Container as="main" size="md" xstyle={styles.main}>
        {view === null ? (
          <Text tone="tertiary">Loading the receipt…</Text>
        ) : view === 'missing' ? (
          <Stack gap="xs">
            <Heading level={1} size="lg">
              Receipt not found
            </Heading>
            <Text tone="secondary">
              This store keeps receipts in memory, so they are gone after it restarts. Ask the store for a copy with your
              order reference.
            </Text>
          </Stack>
        ) : (
          <Card variant="solid" padding="lg">
            <Stack gap="lg">
              <Stack direction="row" justify="between" align="start" gap="md" wrap>
                <Stack gap="xxs">
                  <Heading level={1} size="lg">
                    {view.confirmation.store}
                  </Heading>
                  <Text tone="secondary">{when(view.confirmation.paid_at)}</Text>
                </Stack>
                <Badge tone="success">Paid</Badge>
              </Stack>

              <Stack gap="xxs">
                <Text size="lg" weight="medium">
                  {view.confirmation.amount}
                </Text>
                {view.confirmation.item ? <Text tone="secondary">{view.confirmation.item}</Text> : null}
              </Stack>

              <dl {...stylex.props(styles.rows)}>
                <Row label="Order reference">
                  <Code>{view.confirmation.reference}</Code>
                </Row>
                {view.confirmation.paid_with ? <Row label="Paid by">{view.confirmation.paid_with}</Row> : null}
                <Row label="Approved by">
                  {view.confirmation.approved_by === 'person' ? 'You, in your bank app' : 'The store’s rules, without asking you'}
                </Row>
                <Row label="Payment reference">
                  <Code>{view.confirmation.payment_reference}</Code>
                </Row>
                <Row label="Signature">
                  {view.signature_valid ? 'Valid: signed by the store, not changed since' : 'Not valid: do not rely on this receipt'}
                </Row>
              </dl>

              <Text size="sm" tone="secondary">
                {view.confirmation.keep} The payment reference is the one to give your bank or card issuer if you dispute
                the charge.
              </Text>

              <Stack direction="row" gap="sm" wrap>
                <Button variant="secondary" size="sm" onClick={() => download(view)}>
                  Download the signed receipt
                </Button>
                {view.confirmation.provider_receipt_url ? (
                  <Button variant="ghost" size="sm" href={view.confirmation.provider_receipt_url} target="_blank" rel="noreferrer">
                    Open Stripe’s receipt
                  </Button>
                ) : null}
              </Stack>
            </Stack>
          </Card>
        )}
      </Container>
    </>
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
  main: { paddingBlock: space.xxl },
  rows: { display: 'flex', flexDirection: 'column', gap: space.xs },
  row: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.sm]: '160px 1fr' },
    gap: { default: '2px', [media.sm]: space.md },
    alignItems: 'baseline',
  },
  dt: { fontSize: fontSizes.label, color: colors.textSecondary },
  dd: { minWidth: 0, fontSize: fontSizes.sm, color: colors.textStrong, overflowWrap: 'anywhere' },
});
