import { Button, Card, Stack, Text } from '@/components/ui';
import { DemoPage } from '@/components/demo/DemoPage';

// /bank page on the person's phone: the bank asks for the OK above the threshold.
export default function BankPage() {
  return (
    <DemoPage eyebrow="Bank" title="Approve a payment">
      <Card variant="solid">
        <Stack gap="lg">
          <Text size="lg" weight="medium">
            «Pay €340 to Demo store?»
          </Text>
          <Stack direction="row" gap="sm">
            <Button disabled>Yes</Button>
            <Button variant="secondary" disabled>
              No
            </Button>
          </Stack>
          <Text size="sm" tone="tertiary">
            TODO: show real pending payments and ask for the code (sandbox: 123).
          </Text>
        </Stack>
      </Card>
    </DemoPage>
  );
}
