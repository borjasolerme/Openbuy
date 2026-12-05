import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Container, Eyebrow, Heading, Rule, Text } from '@/components/ui';
import { media, space } from '@/styles/tokens.stylex';

type SectionProps = {
  id: string;
  eyebrow: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
};

/**
 * Grok section pattern: rule with a tick, small grey label, large heading on
 * the left and supporting copy on the right (stacked on phones).
 */
export function Section({ id, eyebrow, title, description, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} {...stylex.props(styles.section)}>
      <Container>
        <Rule xstyle={styles.rule} />
        <Eyebrow xstyle={styles.eyebrow}>{eyebrow}</Eyebrow>
        <header {...stylex.props(styles.header)}>
          <Heading level={2} size="xxl" id={`${id}-title`} xstyle={styles.title}>
            {title}
          </Heading>
          {description ? (
            <Text size="lg" tone="secondary" xstyle={styles.description}>
              {description}
            </Text>
          ) : null}
        </header>
        {children}
      </Container>
    </section>
  );
}

/** Titled group inside a section. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div {...stylex.props(styles.group)}>
      <Eyebrow>{title}</Eyebrow>
      {children}
    </div>
  );
}

const styles = stylex.create({
  section: {
    paddingTop: { default: space.xxxl, [media.md]: space.huge },
    scrollMarginTop: '57px',
  },
  rule: {
    marginBottom: space.lg,
  },
  eyebrow: {
    marginBottom: space.md,
  },
  header: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.lg]: '7fr 5fr' },
    alignItems: 'start',
    gap: { default: space.lg, [media.lg]: space.xxl },
    marginBottom: space.xxl,
  },
  title: {
    maxWidth: '14ch',
  },
  description: {
    maxWidth: '44ch',
  },
  group: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
    marginTop: space.xxl,
  },
});
