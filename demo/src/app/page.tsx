import { Badge, Card, Stack, Text } from '@/components/ui';
import { DemoPage } from '@/components/demo/DemoPage';

// Dashboard (localhost:3000): log of every attempt + 3D globe with arcs.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Every attempt, in one place">
      <Card variant="solid">
        <Stack gap="sm">
          <Badge dot>Globe</Badge>
          <Text tone="secondary">TODO: 3D globe with an arc from each agent to the store (three.js).</Text>
        </Stack>
      </Card>
      <Card variant="solid">
        <Stack gap="sm">
          <Text weight="medium">Log of every attempt</Text>
          <Text size="sm" tone="tertiary">
            Agent · amount · result · reason. No attempts yet.
          </Text>
        </Stack>
      </Card>
    </DemoPage>
  );
}
