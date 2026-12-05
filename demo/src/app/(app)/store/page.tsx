import * as stylex from '@stylexjs/stylex';
import { Badge, Card, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { BuyButtons } from '@/components/demo/BuyButton';
import { DemoPage } from '@/components/demo/DemoPage';
import { MERCHANT, PRODUCTS, formatEur } from '@/lib/products';
import { decideCheckout } from '@openbuy/merchant';
import { POLICY } from '@/lib/openbuy';

// What the store's policy does with each price for a verified agent, shown next to the product.
function ruleFor(price: number): { label: string; tone: BadgeTone } {
  const { outcome } = decideCheckout(POLICY, { agent: 'verified', amount: price, currency: 'EUR' });
  if (outcome === 'allow') return { label: 'Pays at once', tone: 'success' };
  if (outcome === 'needs_approval') return { label: 'Needs OK', tone: 'warning' };
  return { label: 'Blocked', tone: 'danger' };
}

// Demo store. Agents use the API (/api/products, /api/checkout); this page is for people.
export default function StorePage() {
  return (
    <DemoPage eyebrow="Demo store" title={MERCHANT}>
      <Text size="sm" tone="secondary">
        Buy as an AI agent would. “Buy signed” is a trusted agent signing with Web Bot Auth: the badge shows what the
        rules do with it. “Buy unsigned” sends no signature, like Claude today: up to €300, and the person is always
        asked.
      </Text>
      <Stack as="ul" gap="sm" xstyle={styles.list}>
        {PRODUCTS.map((p) => {
          const rule = ruleFor(p.price);
          return (
            <Card as="li" key={p.id} variant="solid">
              <Stack direction="row" justify="between" align="center" gap="md" wrap>
                <Stack gap="xxs">
                  <Text weight="medium">{p.name}</Text>
                  <Text size="sm" tone="secondary">
                    {formatEur(p.price)}
                  </Text>
                </Stack>
                <Stack direction="row" gap="sm" align="center" wrap>
                  <Badge tone={rule.tone}>{rule.label}</Badge>
                  <BuyButtons productId={p.id} />
                </Stack>
              </Stack>
            </Card>
          );
        })}
      </Stack>
    </DemoPage>
  );
}

const styles = stylex.create({
  list: { listStyle: 'none' },
});
