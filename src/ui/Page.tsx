import { Show, children, type JSX } from 'solid-js';
import { goBack } from '../router';
import { cx } from '../lib/cx';
import styles from './Page.module.css';

/**
 * Standard screen: a header with an optional back button and a title, a thin
 * striped band under it, and a centred content column.
 */
export function Page(props: {
  title: string;
  subtitle?: JSX.Element;
  back?: string;
  action?: JSX.Element;
  /** Extra header content under the title, above the striped band. */
  hero?: JSX.Element;
  /** Replace the title row altogether; the content must include the page's `h1`. */
  header?: JSX.Element;
  children: JSX.Element;
  footer?: JSX.Element;
  class?: string;
}) {
  // Resolved once: reading a JSX prop twice would build its content twice.
  const header = children(() => props.header);
  const footer = children(() => props.footer);
  return (
    <div class={cx(styles.page, !!footer() && styles.withFooter, props.class)}>
      <header class={styles.header}>
        <div class={styles.headerInner}>
          <Show
            when={header()}
            fallback={
              <div class={styles.titleRow}>
                <Show when={props.back}>
                  {(back) => (
                    <button
                      type="button"
                      class={styles.back}
                      onClick={() => goBack(back())}
                      aria-label="Back"
                    >
                      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                        <path
                          d="M15 5l-7 7 7 7"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="3"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </button>
                  )}
                </Show>
                <div class={styles.titles}>
                  <h1 class={styles.title}>{props.title}</h1>
                  <Show when={props.subtitle}>
                    <p class={styles.subtitle}>{props.subtitle}</p>
                  </Show>
                </div>
                {props.action}
              </div>
            }
          >
            {header()}
          </Show>
          {props.hero}
        </div>
      </header>
      <div class={styles.stripes} aria-hidden="true" />
      <main class={styles.main}>{props.children}</main>
      <Show when={footer()}>
        <div class={styles.footer}>
          <div class={styles.footerInner}>{footer()}</div>
        </div>
      </Show>
    </div>
  );
}
