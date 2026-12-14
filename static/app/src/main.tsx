import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { App } from './App';
import { WhyPanel } from './WhyPanel';
import { Ctx } from './ui';
import './styles.css';

(async () => {
  await view.theme.enable().catch(() => {});
  const ctx = await view.getContext();
  createRoot(document.getElementById('root')!).render(ctx.moduleKey === 'parley-why-issue'
    ? <Ctx.Provider value={{ siteUrl: String((ctx as any).siteUrl ?? '').replace(/\/$/, ''), teams: [] }}><WhyPanel /></Ctx.Provider>
    : <App />);
})();
