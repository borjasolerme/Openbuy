import type { Metadata } from 'next';
import { AccountProvider } from '@/components/dashboard/AccountContext';
import { Activity } from '@/components/dashboard/Activity';
import { DashboardTabs } from '@/components/dashboard/DashboardTabs';
import { GuardrailsEditor } from '@/components/dashboard/GuardrailsEditor';
import { SdkGuide } from '@/components/dashboard/SdkGuide';
import { StoreDashboard } from '@/components/dashboard/StoreDashboard';
import { DemoPage } from '@/components/demo/DemoPage';

export const metadata: Metadata = { title: 'Dashboard' };

// The whole product in one place: transactions on the globe, what happened, the guardrails, and the SDK.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Your store" size="lg">
      <AccountProvider>
        <DashboardTabs
          tabs={[
            { id: 'globe', label: 'Globe', content: <StoreDashboard /> },
            { id: 'activity', label: 'Activity', content: <Activity /> },
            { id: 'guardrails', label: 'Guardrails', content: <GuardrailsEditor /> },
            { id: 'sdk', label: 'SDK', content: <SdkGuide /> },
          ]}
        />
      </AccountProvider>
    </DemoPage>
  );
}
