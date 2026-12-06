import type { Metadata } from 'next';
import { AccountProvider } from '@/components/dashboard/AccountContext';
import { Activity } from '@/components/dashboard/Activity';
import { AttemptsProvider } from '@/components/dashboard/AttemptsContext';
import { DashboardTabs } from '@/components/dashboard/DashboardTabs';
import { GetStarted } from '@/components/dashboard/GetStarted';
import { GuardrailsEditor } from '@/components/dashboard/GuardrailsEditor';
import { SdkGuide } from '@/components/dashboard/SdkGuide';
import { Settings } from '@/components/dashboard/Settings';
import { StoreDashboard } from '@/components/dashboard/StoreDashboard';
import { AppPage } from '@/components/layout/AppPage';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false, follow: false } };

// The whole product in one place: transactions on the globe, what happened, the guardrails, and the SDK.
export default function DashboardPage() {
  return (
    <AppPage title="Dashboard" size="lg">
      <AccountProvider>
        {/* One live attempt log, shared by the Globe and Activity tabs. */}
        <AttemptsProvider>
          <DashboardTabs
            tabs={[
              { id: 'globe', label: 'Globe', content: <StoreDashboard /> },
              { id: 'activity', label: 'Activity', content: <Activity /> },
              { id: 'guardrails', label: 'Guardrails', content: <GuardrailsEditor /> },
              { id: 'sdk', label: 'SDK', content: <SdkGuide /> },
              { id: 'settings', label: 'Settings', content: <Settings /> },
            ]}
          />
          {/* In the corner, on every tab, until the SDK reports its first request. */}
          <GetStarted />
        </AttemptsProvider>
      </AccountProvider>
    </AppPage>
  );
}
