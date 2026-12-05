import * as stylex from '@stylexjs/stylex';
import { Card, Stack, Text } from '@/components/ui';
import { BuyButtons } from '@/components/demo/BuyButton';
import { MERCHANT, PRODUCTS, formatEur } from '@/lib/products';

/** A small demo store to buy from as an agent would, to see the guardrails work. */
export function TryIt() {
  return (
    <Stack gap="lg">
      <Text tone="secondary">
        {MERCHANT} runs the SDK with your guardrails and reports to Activity. “Buy signed” is a trusted agent signing
        with Web Bot Auth. “Buy unsigned” sends no signature, like Claude today. Payments are simulated.
      </Text>
      <Stack as="ul" gap="sm" xstyle={styles.list}>
        {PRODUCTS.map((product) => (
          <Card as="li" key={product.id} variant="solid">
            <Stack direction="row" justify="between" align="center" gap="md" wrap>
              <Stack gap="xxs">
                <Text weight="medium">{product.name}</Text>
                <Text size="sm" tone="secondary">
                  {formatEur(product.price)}
                </Text>
              </Stack>
              <BuyButtons productId={product.id} />
            </Stack>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
}

const styles = stylex.create({
  list: { listStyle: 'none' },
});
