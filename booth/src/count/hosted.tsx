// The counting in the build at render.cad2tools.org. vite.config.ts puts this in place of none.ts, in that build only
// (ADR 0011). Its exports must match none.ts.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { makeCounter, type Count } from './counter';

const counter = makeCounter({
  host: location.hostname,
  asked: (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true || navigator.doNotTrack === '1',
  store: () => localStorage,
  fetch: (url, options) => fetch(url, options),
});
export const count: Count = counter;

export const PROMISE: string = 'your CAD never leaves this computer';

export function CountingLine(): JSX.Element {
  const [off, setOff] = useState(counter.isOff());
  const [saved, setSaved] = useState(true);
  const turn = (): void => {
    setSaved(counter.turn(!off));
    setOff(!off);
  };
  return (
    <p data-testid="counting">
      On cad2tools.org, we count how often the booth is opened, and totals such as how many renders finish. We never get your CAD, your file names or anything you type.{' '}
      <a href="https://cad2tools.org/privacy" target="_blank" rel="noopener noreferrer" title="Opens in a new tab">
        What we count, and why
      </a>
      .{' '}
      {counter.here && (
        <>
          <span role="status">
            {counter.asked ? 'Your browser asks sites not to track you, so nothing is counted.' : off ? 'Counting is off in this browser.' : 'Counting is on.'}
            {!saved && " Your browser can't save that, so it lasts until you close the page."}
          </span>{' '}
          {!counter.asked && (
            <button type="button" class="in-text" onClick={turn}>
              {off ? 'Turn it on' : 'Turn it off'}
            </button>
          )}
        </>
      )}
    </p>
  );
}
