'use client';

import { useEffect, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { colors, space } from '@/styles/tokens.stylex';

export type DashboardTab = { id: string; label: string; content: ReactNode };

/** The dashboard's sections. The open one is kept in the URL hash, so it can be linked and survives a reload. */
export function DashboardTabs({ tabs }: { tabs: DashboardTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (tabs.some((tab) => tab.id === id)) setActive(id);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [tabs]);

  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <>
      <div role="tablist" aria-label="Dashboard sections" {...stylex.props(styles.tabs)}>
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`panel-${tab.id}`}
            variant={tab.id === current?.id ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => {
              setActive(tab.id);
              window.history.replaceState(null, '', `#${tab.id}`);
            }}
          >
            {tab.label}
          </Button>
        ))}
      </div>
      {current ? (
        <div role="tabpanel" id={`panel-${current.id}`} aria-labelledby={`tab-${current.id}`} {...stylex.props(styles.panel)}>
          {current.content}
        </div>
      ) : null}
    </>
  );
}

const styles = stylex.create({
  tabs: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.xxs,
    paddingBottom: space.sm,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colors.border,
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
  },
});
