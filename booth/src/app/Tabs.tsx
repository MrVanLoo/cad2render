import type { ComponentChildren, JSX } from 'preact';
import { useRef } from 'preact/hooks';

export const TABS = ['Render', 'Camera', 'Scene', 'Lighting', 'Parts', 'Motion'] as const;
export type TabName = (typeof TABS)[number];

const tabId = (n: TabName): string => `tab-${n.toLowerCase()}`;
const panelId = (n: TabName): string => `panel-${n.toLowerCase()}`;

/** The tab an arrow, Home or End key moves to, or null for any other key. */
export function tabForKey(key: string, from: TabName): TabName | null {
  const i = TABS.indexOf(from);
  const last = TABS.length - 1;
  const to: Record<string, number> = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last };
  const next = to[key];
  return next === undefined ? null : (TABS[next] ?? null);
}

/** The ARIA tabs pattern: one Tab stop, and arrow keys, Home and End switch tabs. */
export function TabList({ selected, onSelect }: { selected: TabName; onSelect: (n: TabName) => void }): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  return (
    <div class="tabs" role="tablist" aria-label="Settings" ref={list}>
      {TABS.map((n) => (
        <button
          key={n}
          type="button"
          role="tab"
          id={tabId(n)}
          aria-controls={panelId(n)}
          aria-selected={n === selected}
          tabIndex={n === selected ? 0 : -1}
          onClick={() => onSelect(n)}
          onKeyDown={(e) => {
            const next = tabForKey(e.key, n);
            if (!next) return;
            e.preventDefault();
            onSelect(next);
            list.current?.querySelector<HTMLElement>(`#${tabId(next)}`)?.focus();
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/** A hidden panel stays in the page, so its values and its scroll of parts are kept. */
export function TabPanel({ name, selected, children }: { name: TabName; selected: TabName; children: ComponentChildren }): JSX.Element {
  return (
    <div class="panel" role="tabpanel" id={panelId(name)} aria-labelledby={tabId(name)} hidden={name !== selected}>
      {children}
    </div>
  );
}
