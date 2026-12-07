import { useCallback, useMemo, useState } from 'react';
import { weeks, months, dayNames, problemUrl, videoUrl } from './data/plan';
import { resources } from './data/resources';
import { jobs, skills, market, researchedOn } from './data/jobs';
import { blocksFor, dayIndexFromDate, dateFor, DEFAULT_START, TOTAL_DAYS, type Mode, type Block } from './data/schedule';
import { useStored } from './store';
import { useCloudSync, type Synced, type SyncStatus } from './sync';

type Tab = 'today' | 'plan' | 'jobs' | 'resources' | 'progress';
type Done = Record<string, boolean>;

const fmt = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [start, setStartRaw] = useStored('cs.start', DEFAULT_START);
  const [mode, setModeRaw] = useStored<Mode>('cs.mode', 'notice');
  const [done, setDone] = useStored<Done>('cs.done', {});
  const [updatedAt, setUpdatedAt] = useStored<number>('cs.updatedAt', 0);
  const [syncCode, setSyncCode] = useStored<string>('cs.syncCode', '');
  const touch = () => setUpdatedAt(Date.now());
  const setStart = (v: string) => { setStartRaw(v); touch(); };
  const setMode = (v: Mode) => { setModeRaw(v); touch(); };
  const toggle = (id: string) => { setDone((d) => ({ ...d, [id]: !d[id] })); touch(); };

  const apply = useCallback((s: Synced) => {
    setStartRaw(s.start); setModeRaw(s.mode as Mode); setDone(s.done || {}); setUpdatedAt(s.updatedAt);
  }, [setStartRaw, setModeRaw, setDone, setUpdatedAt]);
  const syncStatus = useCloudSync(syncCode, { start, mode, done, updatedAt }, apply);

  const todayIdx = dayIndexFromDate(start);
  const clamp = (n: number) => Math.max(0, Math.min(TOTAL_DAYS - 1, n));
  const [sel, setSel] = useState<number>(clamp(todayIdx));

  const openDay = (abs: number) => { setSel(clamp(abs)); setTab('today'); window.scrollTo(0, 0); };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="eyebrow">Career switch · Backend SDE</span>
          <h1>16-Week Interview Plan</h1>
        </div>
        <nav className="tabs" aria-label="Sections">
          {([['today', 'Day plan'], ['plan', '16 weeks'], ['jobs', 'Jobs & skills'], ['resources', 'Resources'], ['progress', 'Progress']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}>{l}</button>
          ))}
        </nav>
      </header>

      <section className="settings">
        <label>Start date (a Monday)
          <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
        </label>
        <label>Mode
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="notice">On notice — 3 h mornings (Mon–Fri)</option>
            <option value="full">Full time — ~7 h a day</option>
          </select>
        </label>
        <SyncBox code={syncCode} setCode={setSyncCode} status={syncStatus} />
        <span className="muted small">{todayIdx < 0 ? `Starts in ${-todayIdx} day${todayIdx === -1 ? '' : 's'}` : todayIdx >= TOTAL_DAYS ? 'Plan complete' : `Today is Day ${todayIdx + 1} of ${TOTAL_DAYS}`}</span>
      </section>

      <main>
        {tab === 'today' && <DayView abs={sel} setAbs={(n) => setSel(clamp(n))} start={start} mode={mode} done={done} toggle={toggle} todayIdx={todayIdx} />}
        {tab === 'plan' && <PlanView start={start} openDay={openDay} done={done} mode={mode} />}
        {tab === 'jobs' && <JobsView />}
        {tab === 'resources' && <ResourcesView />}
        {tab === 'progress' && <ProgressView done={done} toggle={toggle} mode={mode} />}
      </main>

      <footer className="foot muted small">Progress saves on this device automatically, and to the cloud when a sync code is set. Job research: {researchedOn}.</footer>
    </div>
  );
}

function DayView({ abs, setAbs, start, mode, done, toggle, todayIdx }: { abs: number; setAbs: (n: number) => void; start: string; mode: Mode; done: Done; toggle: (id: string) => void; todayIdx: number }) {
  const wi = Math.floor(abs / 7);
  const di = abs % 7;
  const w = weeks[wi];
  const blocks = useMemo(() => blocksFor(wi, di, mode), [wi, di, mode]);
  const doneCount = blocks.filter((b) => b.kind !== 'break' && done[b.id]).length;
  const total = blocks.filter((b) => b.kind !== 'break').length;

  return (
    <div>
      <div className="dayhead">
        <button className="nav" onClick={() => setAbs(abs - 1)} disabled={abs === 0} aria-label="Previous day">‹</button>
        <div className="dayinfo">
          <span className="eyebrow">Month {w.month} · Week {w.n} · {dayNames[di] === fmt(dateFor(start, abs)).slice(0, 3) ? fmt(dateFor(start, abs)) : `Plan ${dayNames[di]} · ${fmt(dateFor(start, abs))}`}</span>
          <h2>{w.title}</h2>
          <span className="muted">Day {abs + 1} of {TOTAL_DAYS} · {doneCount}/{total} blocks done</span>
        </div>
        <button className="nav" onClick={() => setAbs(abs + 1)} disabled={abs === TOTAL_DAYS - 1} aria-label="Next day">›</button>
      </div>
      {todayIdx >= 0 && todayIdx < TOTAL_DAYS && abs !== todayIdx && (
        <button className="link" onClick={() => setAbs(todayIdx)}>Jump to today</button>
      )}
      <ol className="timeline">
        {blocks.map((b) => <BlockRow key={b.id} b={b} done={!!done[b.id]} toggle={() => toggle(b.id)} />)}
      </ol>
    </div>
  );
}

function BlockRow({ b, done, toggle }: { b: Block; done: boolean; toggle: () => void }) {
  const res = b.resKey ? resources[b.resKey] : undefined;
  return (
    <li className={`block k-${b.kind}${done ? ' done' : ''}`}>
      <div className="time">{b.start === '—' ? 'Weekend' : <>{b.start}<span>–{b.end}</span></>}</div>
      <div className="body">
        <div className="btitle">
          {b.kind !== 'break' && (
            <input type="checkbox" checked={done} onChange={toggle} aria-label={`Mark ${b.title} done`} />
          )}
          <span className={`tag t-${b.kind}`}>{b.kind === 'dsa' ? 'DSA' : b.kind}</span>
          <strong>{b.title}</strong>
        </div>
        {b.problems && b.problems.length > 0 && (
          <ul className="probs">
            {b.problems.map((p) => (
              <li key={p.name}>
                <a href={problemUrl(p)} target="_blank" rel="noreferrer">{p.name}</a>
                {p.level && <span className={`lvl l-${p.level}`}>{p.level}</span>}
                <a className="vid" href={videoUrl(p)} target="_blank" rel="noreferrer">video</a>
              </li>
            ))}
          </ul>
        )}
        {b.detail && <p>{b.detail}</p>}
        {res && <a className="res" href={res.url} target="_blank" rel="noreferrer">→ {res.name}</a>}
      </div>
    </li>
  );
}

function PlanView({ start, openDay, done, mode }: { start: string; openDay: (n: number) => void; done: Done; mode: Mode }) {
  return (
    <div className="plan">
      {months.map((m) => (
        <section key={m.n} className="month">
          <span className="eyebrow">Month {m.n}</span>
          <h2>{m.title}</h2>
          <p className="muted">{m.goal}</p>
          {weeks.filter((w) => w.month === m.n).map((w) => {
            const wi = w.n - 1;
            return (
              <details key={w.n} className="week">
                <summary><span className="wn">W{w.n}</span> {w.title} <span className="muted small">· from {fmt(dateFor(start, wi * 7))} · {weekPct(wi, done, mode)}% done</span></summary>
                <table>
                  <thead><tr><th>Day</th><th>DSA</th><th>Learn</th><th>Build</th></tr></thead>
                  <tbody>
                    {w.days.map((d, di) => (
                      <tr key={di}>
                        <td><button className="link" onClick={() => openDay(wi * 7 + di)}>{dayNames[di]}</button></td>
                        <td>{d.dsa.length ? d.dsa.map((p) => p.name).join(' · ') : d.dsaTask}</td>
                        <td>{d.learn}</td>
                        <td>{d.build}</td>
                      </tr>
                    ))}
                    <tr>
                      <td><button className="link" onClick={() => openDay(wi * 7 + 6)}>Sun</button></td>
                      <td colSpan={3}>Virtual contest + revision · {w.sunday}</td>
                    </tr>
                  </tbody>
                </table>
              </details>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function weekPct(wi: number, done: Done, mode: Mode) {
  let t = 0, d = 0;
  for (let di = 0; di < 7; di++) for (const b of blocksFor(wi, di, mode)) if (b.kind !== 'break') { t++; if (done[b.id]) d++; }
  return t ? Math.round((d / t) * 100) : 0;
}

function JobsView() {
  return (
    <div className="jobs">
      <p className="lead">I read current postings from your target companies ({researchedOn}). With ~2.5 years of Java/Spring, Salesforce MTS, Rippling SE I/II and Razorpay SDE match your experience today; Atlassian and Databricks are stretch roles. The table below shows where the plan covers each skill they ask for.</p>
      <div className="cards">
        {jobs.map((j) => (
          <article key={j.company} className="card">
            <div className="cardhead">
              <h3>{j.company}</h3>
              <span className={`fit f-${j.fitLevel}`}>{j.fitLevel === 'good' ? 'Good fit now' : 'Stretch'}</span>
            </div>
            <p className="role">{j.role}</p>
            <p className="muted small">{j.location}</p>
            <ul>{j.asks.map((a) => <li key={a}>{a}</li>)}</ul>
            <p className="fittext">{j.fit}</p>
            <p className="small">Sources: {j.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}</p>
          </article>
        ))}
      </div>
      <h2>Skills these jobs ask for</h2>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Skill</th><th>Priority</th><th>Asked by</th><th>Covered in</th></tr></thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.skill}><td><strong>{s.skill}</strong></td><td><span className={`pri p-${s.priority}`}>{s.priority}</span></td><td>{s.askedBy}</td><td>{s.weeks}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Market signals</h2>
      <ul className="market">
        {market.map((m) => <li key={m.text}>{m.text} <a href={m.source} target="_blank" rel="noreferrer">source</a></li>)}
      </ul>
    </div>
  );
}

function ResourcesView() {
  const areas = Array.from(new Set(Object.values(resources).map((r) => r.area)));
  return (
    <div>
      <p className="lead">Everything here is free. Each block in the day plan links to the one you need.</p>
      {areas.map((a) => (
        <section key={a} className="resarea">
          <h2>{a}</h2>
          <ul className="reslist">
            {Object.values(resources).filter((r) => r.area === a).map((r) => (
              <li key={r.name}><a href={r.url} target="_blank" rel="noreferrer">{r.name}</a><span className="muted"> — {r.use}</span></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ProgressView({ done, toggle, mode }: { done: Done; toggle: (id: string) => void; mode: Mode }) {
  const pcts = weeks.map((_, wi) => weekPct(wi, done, mode));
  const overall = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
  return (
    <div>
      <p className="lead">Overall: <strong>{overall}%</strong> of all blocks done.</p>
      <div className="weekgrid">
        {pcts.map((p, i) => (
          <div key={i} className="wcell">
            <span>W{i + 1}</span>
            <div className="bar"><div style={{ width: `${p}%` }} /></div>
            <span className="small muted">{p}%</span>
          </div>
        ))}
      </div>
      <h2>Monthly checkpoints</h2>
      <p className="muted">Miss more than one? Repeat that month’s weakest week before moving on.</p>
      <div className="cards">
        {weeks.filter((w) => w.checkpoint).map((w) => (
          <article key={w.n} className="card">
            <h3>Month {w.month} · end of Week {w.n}</h3>
            <ul className="checks">
              {w.checkpoint!.map((c, i) => {
                const id = `cp-${w.n}-${i}`;
                return <li key={id}><label><input type="checkbox" checked={!!done[id]} onChange={() => toggle(id)} /> {c}</label></li>;
              })}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

const statusText: Record<SyncStatus, string> = {
  off: 'Saved on this device only',
  loading: 'Loading your progress…',
  saving: 'Saving…',
  saved: 'Saved to cloud ✓',
  not_configured: 'Cloud save is not set up on the server yet — saved on this device',
  offline: 'Offline — saved on this device, will sync later',
};

function SyncBox({ code, setCode, status }: { code: string; setCode: (c: string) => void; status: SyncStatus }) {
  const [draft, setDraft] = useState(code);
  return (
    <div className="sync">
      <label>Sync code (same on every device)
        <span className="syncrow">
          <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. a private phrase" autoComplete="off" />
          <button className="btn" onClick={() => setCode(draft.trim())} disabled={draft.trim() === code}>{code ? 'Change' : 'Connect'}</button>
        </span>
      </label>
      <span className={`syncstatus s-${status}`} role="status">{statusText[status]}</span>
    </div>
  );
}
