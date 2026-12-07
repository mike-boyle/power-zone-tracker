import { For } from 'solid-js';
import type { Route } from '../router';
import { href } from '../router';
import { cx } from '../lib/cx';
import styles from './TabBar.module.css';

interface Tab {
  label: string;
  path: string;
  matches: Route['name'][];
}

const TABS: Tab[] = [
  { label: 'Today', path: '/', matches: ['today'] },
  { label: 'Plan', path: '/plan', matches: ['plan', 'programs', 'program'] },
  { label: 'Rides', path: '/library', matches: ['library', 'ride'] },
  { label: 'Progress', path: '/progress', matches: ['progress'] },
  { label: 'You', path: '/you', matches: ['you', 'summary', 'floatingTimer'] },
];

export function TabBar(props: { active: Route['name'] }) {
  return (
    <nav class={styles.bar} aria-label="Main">
      <For each={TABS}>
        {(tab) => {
          const on = () => tab.matches.includes(props.active);
          return (
            <a
              class={cx(styles.tab, on() && styles.on)}
              href={href(tab.path)}
              aria-current={on() ? 'page' : undefined}
            >
              {tab.label}
            </a>
          );
        }}
      </For>
    </nav>
  );
}
