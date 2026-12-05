import type { Metadata } from 'next';
import { AccountProvider } from '@/components/dashboard/AccountContext';
import { Activity } from '@/components/dashboard/Activity';
import { AttemptsProvider } from '@/components/dashboard/AttemptsContext';
import { DashboardTabs } from '@/components/dashboard/DashboardTabs';
import { GuardrailsEditor } from '@/components/dashboard/GuardrailsEditor';
import { SdkGuide } from '@/components/dashboard/SdkGuide';
import { Settings } from '@/components/dashboard/Settings';
import { StoreDashboard } from '@/components/dashboard/StoreDashboard';
import { TryIt } from '@/components/dashboard/TryIt';
import { DemoPage } from '@/components/demo/DemoPage';

export const metadata: Metadata = { title: 'Dashboard' };

// The whole product in one place: transactions on the globe, what happened, the guardrails,
// a store to try them on, and the SDK.
export default function DashboardPage() {
  return (
    <DemoPage eyebrow="Dashboard" title="Your store" size="lg">
      <AccountProvider>
        {/* One live attempt log, shared by the Globe and Activity tabs. */}
        <AttemptsProvider>
          <DashboardTabs
            tabs={[
              { id: 'globe', label: 'Globe', content: <StoreDashboard /> },
              { id: 'activity', label: 'Activity', content: <Activity /> },
              { id: 'guardrails', label: 'Guardrails', content: <GuardrailsEditor /> },
              { id: 'try', label: 'Try it', content: <TryIt /> },
              { id: 'sdk', label: 'SDK', content: <SdkGuide /> },
              { id: 'settings', label: 'Settings', content: <Settings /> },
            ]}
          />
        </AttemptsProvider>
      </AccountProvider>
    </DemoPage>
  );
}
