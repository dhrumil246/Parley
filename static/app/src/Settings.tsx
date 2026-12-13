import { useEffect, useState } from 'react';
import { call } from './api';
import { ErrorNote } from './ui';

type Team = { id: string; name: string; projectKey: string; capacityPerWeek: number };
type S = { enabledProjects: string[]; enabledSpaces: string[]; commentProjects: string[]; nightlySummit: boolean; killSwitch: boolean; dailyTokenCap: number; teams: Team[] };
// Matches scripts/seedPlan.ts settings; only fills the form, an admin still saves.
const DEMO: Partial<S> = { enabledProjects: ['PAY', 'CORE', 'APP'], enabledSpaces: ['ENG'], commentProjects: ['PAY'], teams: [
  { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 3 }, { id: 'plat', name: 'Platform', projectKey: 'CORE', capacityPerWeek: 2 },
  { id: 'mob', name: 'Mobile', projectKey: 'APP', capacityPerWeek: 3 }] };
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [admin, setAdmin] = useState(false);
  const [budget, setBudget] = useState<{ cap: number; remaining: number } | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    call<{ settings: S; isAdmin: boolean }>('getSettings').then((r) => { setS(r.settings); setAdmin(r.isAdmin); }, setError);
    call<{ cap: number; remaining: number }>('budgetStatus').then(setBudget, () => {});
  }, []);
  if (!s) return error ? <ErrorNote error={error} /> : <p className="muted">Loading…</p>;
  const set = (p: Partial<S>) => { setS({ ...s, ...p }); setSaved(false); };
  const setTeam = (i: number, p: Partial<Team>) => set({ teams: s.teams.map((t, j) => (j === i ? { ...t, ...p } : t)) });
  const save = async () => { setError(null); try { setS(await call<S>('saveSettings', { settings: s })); setSaved(true); } catch (e) { setError(e); } };

  return (
    <form className="settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {!admin && <p className="muted">Only Jira admins can change these settings.</p>}
      <fieldset disabled={!admin}>
        <h3>Teams at the table</h3>
        <p className="muted">Each team is one Jira project. Its delegate speaks for the epics in that project.</p>
        {s.teams.map((t, i) => (
          <div className="team-row" key={i}>
            <label>Name<input value={t.name} onChange={(e) => setTeam(i, { name: e.target.value })} /></label>
            <label>Project key<input value={t.projectKey} onChange={(e) => setTeam(i, { projectKey: e.target.value.toUpperCase(), id: e.target.value.toLowerCase() })} /></label>
            <label>Issues per week<input type="number" min={1} value={t.capacityPerWeek} onChange={(e) => setTeam(i, { capacityPerWeek: Number(e.target.value) })} /></label>
            <button type="button" onClick={() => set({ teams: s.teams.filter((_, j) => j !== i) })}>Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ teams: [...s.teams, { id: '', name: '', projectKey: '', capacityPerWeek: 5 }] })}>Add a team</button>
        {!s.teams.length && <button type="button" onClick={() => set(DEMO)}>Use the demo teams</button>}

        <h3>What Parley reads</h3>
        <label>Jira projects to watch for decisions<input value={s.enabledProjects.join(', ')} onChange={(e) => set({ enabledProjects: list(e.target.value) })} placeholder="PAY, CORE" /></label>
        <label>Confluence spaces to watch<input value={s.enabledSpaces.join(', ')} onChange={(e) => set({ enabledSpaces: list(e.target.value) })} placeholder="ENG" /></label>
        <label>Projects where Parley may comment on issues that reverse a decision<input value={s.commentProjects.join(', ')} onChange={(e) => set({ commentProjects: list(e.target.value) })} /></label>

        <h3>AI spend</h3>
        <label>Daily token limit<input type="number" min={10000} step={10000} value={s.dailyTokenCap} onChange={(e) => set({ dailyTokenCap: Number(e.target.value) })} /></label>
        {budget && <p className="muted">{budget.remaining.toLocaleString()} of {budget.cap.toLocaleString()} tokens left today.</p>}
        <label className="check"><input type="checkbox" checked={s.nightlySummit} onChange={(e) => set({ nightlySummit: e.target.checked })} /> Hold a summit every night</label>
        <label className="check"><input type="checkbox" checked={s.killSwitch} onChange={(e) => set({ killSwitch: e.target.checked })} /> Pause all AI work</label>
        <footer><button className="primary" type="submit">Save settings</button>{saved && <span className="muted">Saved.</span>}</footer>
      </fieldset>
      <ErrorNote error={error} />
    </form>
  );
}
