import type { Metadata } from 'next';
import { AccountProvider } from '@/components/dashboard/AccountContext';
import { Activity } from '@/components/dashboard/Activity';
import { DashboardTabs } from '@/components/dashboard/DashboardTabs';
import { GuardrailsEditor } from '@/components/dashboard/GuardrailsEditor';
import { SdkGuide } from '@/components/dashboard/SdkGuide';
import { TryIt } from '@/components/dashboard/TryIt';
import { DemoPage } from '@/components/demo/DemoPage';

export const metadata: Metadata = { title: 'Dashboard' };

// The whole product in one place: what happened, the guardrails, a store to try them on, and the SDK.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Your store">
      <AccountProvider>
        <DashboardTabs
          tabs={[
            { id: 'activity', label: 'Activity', content: <Activity /> },
            { id: 'guardrails', label: 'Guardrails', content: <GuardrailsEditor /> },
            { id: 'try', label: 'Try it', content: <TryIt /> },
            { id: 'sdk', label: 'SDK', content: <SdkGuide /> },
          ]}
        />
      </AccountProvider>
    </DemoPage>
  );
}
