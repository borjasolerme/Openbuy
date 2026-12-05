import * as stylex from '@stylexjs/stylex';
import { Badge, Card, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { DemoPage } from '@/components/demo/DemoPage';
import { MERCHANT, PRODUCTS, formatEur } from '@/lib/products';
import { DEFAULT_RULES } from '@openbuy/merchant';

// What the rules (check 4) do with each price, shown next to the product.
function ruleFor(price: number): { label: string; tone: BadgeTone } {
  if (price <= DEFAULT_RULES.autoApproveMax) return { label: 'Pays at once', tone: 'success' };
  if (price <= DEFAULT_RULES.blockAbove) return { label: 'Needs OK', tone: 'warning' };
  return { label: 'Blocked', tone: 'danger' };
}

// Demo store. Agents use the API (/api/products, /api/checkout); this page is for people.
export default function StorePage() {
  return (
    <DemoPage eyebrow="Demo store" title={MERCHANT}>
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
                <Badge tone={rule.tone}>{rule.label}</Badge>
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
