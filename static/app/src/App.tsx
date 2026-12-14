import { useEffect, useState } from 'react';
import { view } from '@forge/bridge';
import { call } from './api';
import { Review } from './Review';
import { Decisions } from './Decisions';
import { Forecast } from './Forecast';
import { Settings } from './Settings';
import { Ctx, type Team } from './ui';

const TABS = { Review, Decisions, Forecast, Settings } as const;
type Tab = keyof typeof TABS;

export function App() {
  const [tab, setTab] = useState<Tab>('Review');
  const [ctx, setCtx] = useState<{ siteUrl: string; teams: Team[] }>({ siteUrl: '', teams: [] });
  const [pending, setPending] = useState(0);
  const [budget, setBudget] = useState<{ cap: number; remaining: number; killSwitch: boolean } | null>(null);
  const refreshCounts = () => {
    call<unknown[]>('pendingDeals').then((d) => setPending(d.length), () => setPending(0));
    call<typeof budget>('budgetStatus').then(setBudget, () => {});
  };
  useEffect(() => {
    view.getContext().then((c: any) => setCtx((x) => ({ ...x, siteUrl: String(c?.siteUrl ?? '').replace(/\/$/, '') })), () => {});
    call<{ settings: { teams: Team[] } }>('getSettings').then((r) => setCtx((x) => ({ ...x, teams: r.settings.teams })), () => {});
    refreshCounts();
  }, []);
  const View = TABS[tab];
  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <header className="topbar">
          <span className="wordmark">Parley</span>
          <nav className="tabs" role="tablist" aria-label="Parley">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {t}{t === 'Review' && pending > 0 && <span className="count" aria-label={`${pending} awaiting review`}>{pending}</span>}
              </button>
            ))}
          </nav>
          {budget && (
            <span className="budget" title="AI tokens left today. Admins set the limit in Settings.">
              {budget.killSwitch ? 'AI paused' : <><meter min={0} max={budget.cap} value={budget.remaining} />{Math.round(budget.remaining / 1000)}k tokens left today</>}
            </span>
          )}
        </header>
        <main className="body"><View onChange={refreshCounts} /></main>
      </div>
    </Ctx.Provider>
  );
}
