import { Button, Lead, Stack } from '@/components/ui';
import { AppPage } from '@/components/layout/AppPage';

/**
 * 404 inside the signed-in area (e.g. /design-system outside development).
 * The (app) layout already draws the header, so this one doesn't.
 */
export default function AppNotFound() {
  return (
    <AppPage title="Page not found">
      <Stack gap="xl" align="start">
        <Lead highlight="This page doesn't exist or has moved.">Check the address, or go to your dashboard.</Lead>
        <Button href="/dashboard">Go to the dashboard</Button>
      </Stack>
    </AppPage>
  );
}
