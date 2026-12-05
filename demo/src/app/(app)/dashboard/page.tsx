import { Badge, Card, Stack, Text } from '@/components/ui';
import { AttemptLog } from '@/components/demo/AttemptLog';
import { DemoPage } from '@/components/demo/DemoPage';

// Dashboard: log of every attempt + 3D globe with arcs.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Every attempt, in one place">
      <Card variant="solid">
        <Stack gap="sm" align="start">
          <Badge dot>Globe</Badge>
          <Text tone="secondary">TODO: 3D globe with an arc from each agent to the store (three.js).</Text>
        </Stack>
      </Card>
      <Card variant="solid">
        <AttemptLog />
      </Card>
    </DemoPage>
  );
}
