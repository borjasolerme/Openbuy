import type { Metadata } from 'next';
import { DemoPage } from '@/components/demo/DemoPage';
import { StoreDashboard } from '@/components/dashboard/StoreDashboard';

export const metadata: Metadata = { title: 'Dashboard' };

// Dashboard: every attempt on the signed-in store, live, on a 3D globe.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Transactions worldwide" size="lg">
      <StoreDashboard />
    </DemoPage>
  );
}
