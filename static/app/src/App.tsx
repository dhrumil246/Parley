import { useState } from 'react';
import { Summit } from './Summit';
import { Decisions } from './Decisions';
import { Forecast } from './Forecast';
import { Settings } from './Settings';

const TABS = { Summit, Decisions, Forecast, Settings } as const;
type Tab = keyof typeof TABS;

export function App() {
  const [tab, setTab] = useState<Tab>('Summit');
  const View = TABS[tab];
  return (
    <div className="page">
      <header className="masthead">
        <h1>Parley</h1>
        <p>Teams negotiate plan conflicts before they become slips, and every decision keeps its reasons.</p>
      </header>
      <nav className="tabs" role="tablist">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>
      <main><View /></main>
    </div>
  );
}
