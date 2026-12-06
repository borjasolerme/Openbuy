import { Heading, Stack, Text } from '@/components/ui';

/** A Settings card's title, with an optional line under it. */
export function CardTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <Stack gap="xxs">
      <Heading level={2} size="sm">
        {title}
      </Heading>
      {hint ? (
        <Text size="sm" tone="secondary">
          {hint}
        </Text>
      ) : null}
    </Stack>
  );
}
