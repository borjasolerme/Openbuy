import { Text } from '@/components/ui';
import { DemoPage } from '@/components/demo/DemoPage';
import { PendingApprovals } from '@/components/demo/PendingApprovals';

// /bank page on the person's phone: the bank asks for the OK above the threshold.
export default function BankPage() {
  return (
    <DemoPage eyebrow="Bank" title="Approve a payment">
      <Text size="sm" tone="secondary">
        This is the person’s bank, on their phone. Openbuy never sees this page or the code: the store only learns
        Yes, No, or no answer after 10 minutes.
      </Text>
      <PendingApprovals />
    </DemoPage>
  );
}
