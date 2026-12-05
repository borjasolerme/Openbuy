import { Card, Stack, Text } from '@/components/ui';
import { AttemptLog } from '@/components/demo/AttemptLog';
import { PendingApprovals } from '@/components/demo/PendingApprovals';

/** What is happening in the store: payments waiting for the person, and every attempt. */
export function Activity() {
  return (
    <>
      <Card variant="solid">
        <Stack gap="md">
          <Stack gap="xxs">
            <Text weight="medium">Waiting for the person</Text>
            <Text size="sm" tone="secondary">
              In production the person answers in their bank’s app. Here you answer for them: Yes needs the sandbox
              code 123. No answer in time, or No, and the agent gets 402.
            </Text>
          </Stack>
          <PendingApprovals />
        </Stack>
      </Card>
      <Card variant="solid">
        <AttemptLog />
      </Card>
    </>
  );
}
