import { useEffect, useState } from 'react';
import { call } from './api';
import { Dot, ErrorNote, useTeamColor, type Team } from './ui';

type S = { enabledProjects: string[]; enabledSpaces: string[]; commentProjects: string[]; nightlySummit: boolean; killSwitch: boolean; dailyTokenCap: number; teams: Team[] };
type Project = { key: string; name: string };
// Matches scripts/seedPlan.ts settings; only fills the form, an admin still saves.
const DEMO: Partial<S> = { enabledProjects: ['PAY', 'CORE', 'APP'], enabledSpaces: ['ENG'], commentProjects: ['PAY'], teams: [
  { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 3 }, { id: 'plat', name: 'Platform', projectKey: 'CORE', capacityPerWeek: 2 },
  { id: 'mob', name: 'Mobile', projectKey: 'APP', capacityPerWeek: 3 }] };

/** Chosen keys as removable chips; new ones from the project list, or typed when there is no list (Confluence spaces). */
function Keys({ id, value, onChange, options }: { id: string; value: string[]; onChange: (v: string[]) => void; options?: Project[] }) {
  const [draft, setDraft] = useState('');
  const add = (k: string) => { const key = k.trim().toUpperCase(); if (key && !value.includes(key)) onChange([...value, key]); setDraft(''); };
  const left = options?.filter((p) => !value.includes(p.key)) ?? [];
  return (
    <div className="keys-field">
      {value.map((k) => (
        <span className="chip" key={k}>{k}{options?.find((p) => p.key === k) && <span className="muted"> {options.find((p) => p.key === k)!.name}</span>}
          <button type="button" aria-label={`Remove ${k}`} onClick={() => onChange(value.filter((x) => x !== k))}>×</button></span>
      ))}
      {options
        ? <select id={id} value="" onChange={(e) => add(e.target.value)} aria-label="Add a project">
            <option value="">Add project…</option>
            {left.map((p) => <option key={p.key} value={p.key}>{p.key}: {p.name}</option>)}
          </select>
        : <input id={id} value={draft} placeholder="Type a space key, press Enter" onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(draft); } }} onBlur={() => add(draft)} />}
    </div>
  );
}

export function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [admin, setAdmin] = useState(false);
  const [projects, setProjects] = useState<Project[] | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const color = useTeamColor();
  useEffect(() => {
    call<{ settings: S; isAdmin: boolean }>('getSettings').then((r) => { setS(r.settings); setAdmin(r.isAdmin); }, setError);
    call<Project[]>('listProjects').then(setProjects, () => setProjects(undefined));
  }, []);
  if (!s) return error ? <ErrorNote error={error} /> : <div className="skeleton"><i /><i /><i /></div>;
  const set = (p: Partial<S>) => { setS({ ...s, ...p }); setDirty(true); setSaved(false); };
  const setTeam = (i: number, p: Partial<Team>) => set({ teams: s.teams.map((t, j) => (j === i ? { ...t, ...p } : t)) });
  const save = async () => { setError(null); try { setS(await call<S>('saveSettings', { settings: s })); setDirty(false); setSaved(true); } catch (e) { setError(e); } };

  return (
    <form className="settings" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {!admin && <p className="notice">Only Jira admins can change these settings. You can read them.</p>}
      <fieldset disabled={!admin}>
        <section>
          <div className="sec-head"><h2>Teams</h2><p className="muted">Each team is one Jira project. Its delegate speaks for that project's epics in a summit.</p></div>
          {s.teams.length > 0 && (
            <table className="grid teams">
              <thead><tr><th>Name</th><th>Project</th><th className="r">Issues per week</th><th /></tr></thead>
              <tbody>{s.teams.map((t, i) => (
                <tr key={i}>
                  <td><Dot color={color(t.id)} /><input aria-label="Team name" value={t.name} onChange={(e) => setTeam(i, { name: e.target.value })} /></td>
                  <td>{projects
                    ? <select aria-label="Project" value={t.projectKey} onChange={(e) => setTeam(i, { projectKey: e.target.value, id: e.target.value.toLowerCase() })}>
                        <option value="">Choose…</option>
                        {projects.map((p) => <option key={p.key} value={p.key}>{p.key}: {p.name}</option>)}
                      </select>
                    : <input aria-label="Project key" value={t.projectKey} onChange={(e) => setTeam(i, { projectKey: e.target.value.toUpperCase(), id: e.target.value.toLowerCase() })} />}</td>
                  <td className="r"><input className="num narrow" aria-label="Issues per week" type="number" min={1} value={t.capacityPerWeek} onChange={(e) => setTeam(i, { capacityPerWeek: Number(e.target.value) })} /></td>
                  <td className="r"><button type="button" className="subtle" onClick={() => set({ teams: s.teams.filter((_, j) => j !== i) })}>Remove</button></td>
                </tr>))}
              </tbody>
            </table>
          )}
          <div className="inline">
            <button type="button" onClick={() => set({ teams: [...s.teams, { id: '', name: '', projectKey: '', capacityPerWeek: 5 }] })}>Add team</button>
            {!s.teams.length && <button type="button" onClick={() => set(DEMO)}>Fill in the demo teams</button>}
          </div>
        </section>

        <section>
          <div className="sec-head"><h2>Sources</h2><p className="muted">Where Parley looks for decisions and checks new work against them.</p></div>
          <label htmlFor="p-watch">Jira projects</label>
          <Keys id="p-watch" value={s.enabledProjects} onChange={(v) => set({ enabledProjects: v })} options={projects} />
          <label htmlFor="p-spaces">Confluence spaces</label>
          <Keys id="p-spaces" value={s.enabledSpaces} onChange={(v) => set({ enabledSpaces: v })} />
          <label htmlFor="p-comment">Comment on issues that reverse a decision, in</label>
          <Keys id="p-comment" value={s.commentProjects} onChange={(v) => set({ commentProjects: v })} options={projects} />
          <p className="hint">The comment says a decision may be reversed and links to Parley. It never quotes the decision.</p>
        </section>

        <section>
          <div className="sec-head"><h2>Automation and spend</h2></div>
          <label className="check"><input type="checkbox" checked={s.nightlySummit} onChange={(e) => set({ nightlySummit: e.target.checked })} />
            <span>Run a summit every night at 2 AM<span className="hint">Deals wait in Review for approval. Nothing changes in Jira on its own.</span></span></label>
          <label className="check"><input type="checkbox" checked={s.killSwitch} onChange={(e) => set({ killSwitch: e.target.checked })} />
            <span>Pause all AI work<span className="hint">Stops decision extraction, reversal checks and summits until you turn it back on.</span></span></label>
          <label htmlFor="p-cap">Daily token limit</label>
          <input id="p-cap" className="num medium" type="number" min={10000} step={10000} value={s.dailyTokenCap} onChange={(e) => set({ dailyTokenCap: Number(e.target.value) })} />
        </section>
      </fieldset>
      {admin && <footer className="save-bar">
        <button className="primary" type="submit" disabled={!dirty}>Save settings</button>
        <span className="muted" role="status">{saved ? 'Saved.' : dirty ? 'Unsaved changes' : ''}</span>
        <ErrorNote error={error} />
      </footer>}
    </form>
  );
}
