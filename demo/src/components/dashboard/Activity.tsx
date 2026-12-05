import { Card } from '@/components/ui';
import { AttemptLog } from '@/components/demo/AttemptLog';

/** What is happening in the store: every attempt its SDK reported. */
export function Activity() {
  return (
    <Card variant="solid">
      <AttemptLog />
    </Card>
  );
}
