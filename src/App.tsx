import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { weeks, months, dayNames, problemUrl, videoUrl } from './data/plan';
import { resources } from './data/resources';
import { jobs, skills, market, researchedOn } from './data/jobs';
import { blocksFor, dayIndexFromDate, dateFor, DEFAULT_START, TOTAL_DAYS, type Block } from './data/schedule';
import { useStored } from './store';
import { useCloudSync, type Synced, type SyncStatus } from './sync';
import { allPosts, blogs } from './data/reading';
import { theory } from './data/theory';

type Tab = 'today' | 'plan' | 'jobs' | 'links' | 'stats';
type Done = Record<string, boolean>;

const fmt = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).toLowerCase();
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// Share of a day's blocks that are ticked (breaks excluded).
function dayPct(abs: number, done: Done) {
  const bs = blocksFor(Math.floor(abs / 7), abs % 7).filter((b) => b.kind !== 'break');
  return bs.length ? bs.filter((b) => done[b.id]).length / bs.length : 0;
}

// ---------- window chrome ----------
function Win({ title, color = 'var(--pink)', right, children, className = '' }: { title: string; color?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`win ${className}`}>
      <header className="winbar" style={{ background: color }}>
        <h2>{title}</h2>
        {right ?? <span className="winbtns" aria-hidden="true">_ □ ×</span>}
      </header>
      <div className="winbody">{children}</div>
    </section>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [start, setStartRaw] = useStored('cs.start', DEFAULT_START);
  const [done, setDone] = useStored<Done>('cs.done', {});
  const [updatedAt, setUpdatedAt] = useStored<number>('cs.updatedAt', 0);
  const [syncCode, setSyncCode] = useStored<string>('cs.syncCode', '');
  const [showSettings, setShowSettings] = useState(false);
  const touch = () => setUpdatedAt(Date.now());
  const setStart = (v: string) => { setStartRaw(v); touch(); };
  const toggle = (id: string) => { setDone((d) => ({ ...d, [id]: !d[id] })); touch(); };

  const apply = useCallback((s: Synced) => {
    setStartRaw(s.start); setDone(s.done || {}); setUpdatedAt(s.updatedAt);
  }, [setStartRaw, setDone, setUpdatedAt]);
  const syncStatus = useCloudSync(syncCode, { start, mode: 'working', done, updatedAt }, apply);

  const todayIdx = dayIndexFromDate(start);
  const clamp = (n: number) => Math.max(0, Math.min(TOTAL_DAYS - 1, n));
  const [sel, setSel] = useState<number>(clamp(todayIdx));
  const openDay = (abs: number) => { setSel(clamp(abs)); setTab('today'); window.scrollTo(0, 0); };

  const tabs: [Tab, string][] = [['today', 'today'], ['plan', 'plan'], ['jobs', 'jobs'], ['links', 'links'], ['stats', 'stats']];

  return (
    <div className="desk">
      <div className="app">
        <header className="top">
          <h1>hanisha.os</h1>
          <div className="topright">
            <span className="date">{fmt(new Date())}</span>
            <button className="iconbtn" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings} aria-label="Settings">⚙</button>
          </div>
        </header>

        {showSettings && (
          <Win title="settings.cfg" color="var(--yellow)" right={<button className="winclose" onClick={() => setShowSettings(false)} aria-label="Close settings">×</button>}>
            <div className="settings">
              <label>start date (a monday)
                <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
              </label>
              <SyncBox code={syncCode} setCode={setSyncCode} status={syncStatus} />
              <p className="hours"><b>mon–fri</b> 10:30–13:00 · <b>sat</b> 10:30–18:30 · <b>sun</b> 10:30–18:30</p>
            </div>
          </Win>
        )}

        <main>
          {tab === 'today' && <TodayView abs={sel} setAbs={(n) => setSel(clamp(n))} start={start} done={done} toggle={toggle} todayIdx={todayIdx} openDay={openDay} />}
          {tab === 'plan' && <PlanView start={start} openDay={openDay} done={done} />}
          {tab === 'jobs' && <JobsView />}
          {tab === 'links' && <ResourcesView />}
          {tab === 'stats' && <StatsView done={done} toggle={toggle} start={start} todayIdx={todayIdx} openDay={openDay} />}
        </main>

        <p className="foot">progress saves on this device, and to the cloud with a sync code. job research: {researchedOn.toLowerCase()}.</p>
      </div>

      <nav className="dock" aria-label="Sections">
        {tabs.map(([k, l]) => (
          <button key={k} className={tab === k ? 'dockbtn on' : 'dockbtn'} onClick={() => { setTab(k); window.scrollTo(0, 0); }} aria-current={tab === k ? 'page' : undefined}>{l}</button>
        ))}
      </nav>
    </div>
  );
}

// ---------- today ----------
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
}

function TodayView({ abs, setAbs, start, done, toggle, todayIdx, openDay }: { abs: number; setAbs: (n: number) => void; start: string; done: Done; toggle: (id: string) => void; todayIdx: number; openDay: (n: number) => void }) {
  const wi = Math.floor(abs / 7);
  const di = abs % 7;
  const w = weeks[wi];
  const blocks = useMemo(() => blocksFor(wi, di), [wi, di]);
  const work = blocks.filter((b) => b.kind !== 'break');
  const doneCount = work.filter((b) => done[b.id]).length;
  const now = useNow();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isToday = abs === todayIdx;

  const live = isToday ? work.find((b) => b.start !== '—' && nowMin >= toMin(b.start) && nowMin < toMin(b.end)) : undefined;
  const current = live ?? work.find((b) => !done[b.id]);
  const elapsed = live ? (nowMin - toMin(live.start)) / (toMin(live.end) - toMin(live.start)) : 0;

  return (
    <div className="stack">
      <div className="dayhead">
        <button className="iconbtn" onClick={() => setAbs(abs - 1)} disabled={abs === 0} aria-label="Previous day">‹</button>
        <div className="dayinfo">
          <span className="kicker">week {String(w.n).padStart(2, '0')}/16 · day {abs + 1}/{TOTAL_DAYS} · {fmt(dateFor(start, abs))}</span>
          <span className="daytitle">{w.title.toLowerCase()}</span>
        </div>
        <button className="iconbtn" onClick={() => setAbs(abs + 1)} disabled={abs === TOTAL_DAYS - 1} aria-label="Next day">›</button>
      </div>
      {todayIdx >= 0 && todayIdx < TOTAL_DAYS && !isToday && <button className="linkbtn" onClick={() => setAbs(todayIdx)}>↩ jump to today</button>}

      {current ? (
        <Win title={live ? 'now_playing.mp3' : 'up_next.mp3'}>
          <div className="np">
            <span className="npmeta">{current.start === '—' ? 'weekend' : `${current.start} – ${current.end}`} · {current.kind}</span>
            <span className="nptitle">{current.title === 'DSA' && current.problems?.length ? current.problems.map((p) => p.name).join(', ') : current.detail && current.kind !== 'dsa' ? current.detail : current.title}</span>
            {current.start !== '—' && (
              <div className="npbar" aria-hidden="true">
                <span>{live ? `${nowMin - toMin(current.start)}m` : '0m'}</span>
                <div className="track"><div style={{ width: `${Math.round(elapsed * 100)}%` }} /></div>
                <span>{toMin(current.end) - toMin(current.start)}m</span>
              </div>
            )}
            <div className="npbtns">
              <button className="btn mint" onClick={() => toggle(current.id)}>✓ done</button>
              {current.resKey && resources[current.resKey] && <a className="btn" href={resources[current.resKey].url} target="_blank" rel="noreferrer">open docs</a>}
              {current.problems?.[0] && <a className="btn" href={problemUrl(current.problems[0])} target="_blank" rel="noreferrer">open problem</a>}
            </div>
          </div>
        </Win>
      ) : (
        <Win title="all_done.wav" color="var(--mint)"><p className="alldone">every block done for this day ✓</p></Win>
      )}

      <Win title="today.txt" color="var(--blue)" right={<span className="wincount">{doneCount}/{work.length} done</span>}>
        <ol className="todo">
          {blocks.map((b) => <Row key={b.id} b={b} done={!!done[b.id]} toggle={() => toggle(b.id)} />)}
        </ol>
      </Win>

      <div className="twocol">
        <StreakWin done={done} todayIdx={todayIdx} />
        <WeekWin done={done} wi={wi} sel={abs} todayIdx={todayIdx} openDay={openDay} />
      </div>
    </div>
  );
}

function Row({ b, done, toggle }: { b: Block; done: boolean; toggle: () => void }) {
  const res = b.resKey ? resources[b.resKey] : undefined;
  if (b.kind === 'break') {
    return <li className="row brk"><span className="t">{b.start}</span><span className="brktext">— {b.title.toLowerCase()} —</span></li>;
  }
  return (
    <li className={`row${done ? ' done' : ''}`}>
      <label className="chk">
        <input type="checkbox" checked={done} onChange={toggle} />
        <span className="box" aria-hidden="true" />
        <span className="t">{b.start}</span>
        <span className={`tag k-${b.kind}`}>{b.kind}</span>
        <span className="rtitle">{b.title}</span>
      </label>
      <div className="rbody">
        {b.problems && b.problems.length > 0 && (
          <ul className="probs">
            {b.problems.map((p) => (
              <li key={p.name}>
                <a href={problemUrl(p)} target="_blank" rel="noreferrer">{p.name}</a>
                {p.level && <span className={`lvl l-${p.level}`}>{p.level.toLowerCase()}</span>}
                <a className="vid" href={videoUrl(p)} target="_blank" rel="noreferrer">▶ video</a>
              </li>
            ))}
          </ul>
        )}
        {b.items && <ul className="items">{b.items.map((t) => <li key={t}>{t}</li>)}</ul>}
        {b.links && b.links.length > 0 && (
          <ul className="probs">
            {b.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.label}</a>{l.tag && <span className="lvl l-Easy">{l.tag}</span>}</li>)}
          </ul>
        )}
        {b.detail && <p>{b.detail}</p>}
        {res && <a className="res" href={res.url} target="_blank" rel="noreferrer">→ {res.name}</a>}
      </div>
    </li>
  );
}

function streakOf(done: Done, todayIdx: number) {
  let i = Math.min(todayIdx, TOTAL_DAYS - 1);
  if (i < 0) return 0;
  if (dayPct(i, done) === 0) i--;
  let n = 0;
  while (i >= 0 && dayPct(i, done) > 0) { n++; i--; }
  return n;
}

function StreakWin({ done, todayIdx }: { done: Done; todayIdx: number }) {
  const n = streakOf(done, todayIdx);
  return (
    <Win title="streak.app" color="var(--lilac)" className="small">
      <span className="big">{n} day{n === 1 ? '' : 's'}</span>
    </Win>
  );
}

function WeekWin({ done, wi, sel, todayIdx, openDay }: { done: Done; wi: number; sel: number; todayIdx: number; openDay: (n: number) => void }) {
  return (
    <Win title={`week_${String(wi + 1).padStart(2, '0')}.bar`} color="var(--lilac)" className="small">
      <div className="weekbar">
        {dayNames.map((d, i) => {
          const abs = wi * 7 + i;
          const p = dayPct(abs, done);
          const cls = abs === sel ? 'sel' : p >= 1 ? 'full' : p > 0 ? 'part' : '';
          return <button key={d} className={`wd ${cls}${abs === todayIdx ? ' today' : ''}`} onClick={() => openDay(abs)} aria-label={`${d}: ${Math.round(p * 100)}% done`}>{d[0]}</button>;
        })}
      </div>
    </Win>
  );
}

// ---------- GitHub-style activity graph ----------
function Activity({ done, start, todayIdx, openDay }: { done: Done; start: string; todayIdx: number; openDay: (n: number) => void }) {
  const level = (p: number) => (p <= 0 ? 0 : p < 0.34 ? 1 : p < 0.67 ? 2 : p < 1 ? 3 : 4);
  let total = 0;
  for (let i = 0; i < TOTAL_DAYS; i++) total += blocksFor(Math.floor(i / 7), i % 7).filter((b) => b.kind !== 'break' && done[b.id]).length;
  const monthLabels = weeks.map((_, wi) => {
    for (let d = 0; d < 7; d++) { const dt = dateFor(start, wi * 7 + d); if (dt.getDate() === 1 || (wi === 0 && d === 0)) return dt.toLocaleDateString('en-IN', { month: 'short' }); }
    return '';
  });
  return (
    <div className="gh">
      <p className="ghhead"><b>{total} blocks</b> done in 16 weeks</p>
      <div className="ghgrid">
        <div className="ghdays" aria-hidden="true"><span /><span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /><span /></div>
        <div className="ghmain">
          <div className="ghmonths" aria-hidden="true">{monthLabels.map((m, i) => <span key={i}>{m}</span>)}</div>
          <div className="ghcells">
            {weeks.map((_, wi) => (
              <div key={wi} className="ghcol">
                {dayNames.map((d, di) => {
                  const abs = wi * 7 + di;
                  const p = dayPct(abs, done);
                  return <button key={d} className={`ghc g${level(p)}${abs === todayIdx ? ' today' : ''}`} onClick={() => openDay(abs)} title={`${fmt(dateFor(start, abs))}: ${Math.round(p * 100)}%`} aria-label={`${fmt(dateFor(start, abs))}, ${Math.round(p * 100)} percent done`} />;
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ghlegend" aria-hidden="true"><span>Less</span>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`ghc g${l}`} />)}<span>More</span></div>
    </div>
  );
}

// ---------- plan ----------
function weekPct(wi: number, done: Done) {
  let t = 0, d = 0;
  for (let di = 0; di < 7; di++) for (const b of blocksFor(wi, di)) if (b.kind !== 'break') { t++; if (done[b.id]) d++; }
  return t ? Math.round((d / t) * 100) : 0;
}

function PlanView({ start, openDay, done }: { start: string; openDay: (n: number) => void; done: Done }) {
  const colors = ['var(--pink)', 'var(--blue)', 'var(--mint)', 'var(--yellow)'];
  return (
    <div className="stack">
      {months.map((m, mi) => (
        <Win key={m.n} title={`month_${m.n}.dir`} color={colors[mi]}>
          <p className="mtitle">{m.title}</p>
          <p className="muted">{m.goal}</p>
          {weeks.filter((w) => w.month === m.n).map((w) => {
            const wi = w.n - 1;
            return (
              <details key={w.n} className="week">
                <summary><span className="wn">w{String(w.n).padStart(2, '0')}</span> {w.title} <span className="muted small">· {fmt(dateFor(start, wi * 7))} · {weekPct(wi, done)}%</span></summary>
                <div className="tablewrap">
                  <table>
                    <thead><tr><th>day</th><th>theory (10:30)</th><th>dsa (that day)</th><th>learn (weekend)</th><th>build (weekend)</th></tr></thead>
                    <tbody>
                      {w.days.map((d, di) => (
                        <tr key={di}>
                          <td><button className="linkbtn" onClick={() => openDay(wi * 7 + di)}>{dayNames[di].toLowerCase()}</button></td>
                          <td>{di < 5 ? theory[wi * 5 + di]?.topic : '—'}</td>
                          <td>{d.dsa.length ? d.dsa.map((p) => p.name).join(' · ') : d.dsaTask}</td>
                          <td>{d.learn}</td>
                          <td>{d.build}</td>
                        </tr>
                      ))}
                      <tr><td><button className="linkbtn" onClick={() => openDay(wi * 7 + 6)}>sun</button></td><td colSpan={4}>virtual contest + revision + engineering blogs · {w.sunday}</td></tr>
                    </tbody>
                  </table>
                </div>
              </details>
            );
          })}
        </Win>
      ))}
    </div>
  );
}

// ---------- jobs ----------
function JobsView() {
  return (
    <div className="stack">
      <Win title="readme.txt" color="var(--yellow)">
        <p>Current postings from target companies ({researchedOn}). With ~2.5 years of Java/Spring, Salesforce MTS, Rippling SE I/II and Razorpay SDE match your experience today; Atlassian and Databricks are stretch roles.</p>
      </Win>
      {jobs.map((j) => (
        <Win key={j.company} title={`${j.company.toLowerCase()}.job`} color={j.fitLevel === 'good' ? 'var(--mint)' : 'var(--yellow)'} right={<span className="wincount">{j.fitLevel === 'good' ? 'good fit now' : 'stretch'}</span>}>
          <p className="mtitle">{j.role}</p>
          <p className="muted small">{j.location}</p>
          <ul className="bul">{j.asks.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="fit">{j.fit}</p>
          <p className="small">sources: {j.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}</p>
        </Win>
      ))}
      <Win title="skills.csv" color="var(--blue)">
        <div className="tablewrap">
          <table>
            <thead><tr><th>skill</th><th>priority</th><th>asked by</th><th>covered in</th></tr></thead>
            <tbody>{skills.map((s) => <tr key={s.skill}><td><b>{s.skill}</b></td><td><span className={`pri p-${s.priority}`}>{s.priority.toLowerCase()}</span></td><td>{s.askedBy}</td><td>{s.weeks}</td></tr>)}</tbody>
          </table>
        </div>
      </Win>
      <Win title="market.log" color="var(--lilac)">
        <ul className="bul">{market.map((m) => <li key={m.text}>{m.text} <a href={m.source} target="_blank" rel="noreferrer">source</a></li>)}</ul>
      </Win>
    </div>
  );
}

// ---------- resources ----------
function ResourcesView() {
  const areas = Array.from(new Set(Object.values(resources).map((r) => r.area)));
  const colors = ['var(--pink)', 'var(--blue)', 'var(--mint)', 'var(--yellow)', 'var(--lilac)'];
  return (
    <div className="stack">
      {areas.map((a, i) => (
        <Win key={a} title={`${a.toLowerCase().replace(/[^a-z]+/g, '_')}.lnk`} color={colors[i % colors.length]}>
          <ul className="links">
            {Object.values(resources).filter((r) => r.area === a).map((r) => (
              <li key={r.name}><a href={r.url} target="_blank" rel="noreferrer">{r.name}</a><span className="muted"> — {r.use}</span></li>
            ))}
          </ul>
        </Win>
      ))}
      {(['LLD', 'HLD'] as const).map((k) => (
        <Win key={k} title={`${k.toLowerCase()}_blogs.lnk`} color={k === 'LLD' ? 'var(--mint)' : 'var(--blue)'}>
          <ul className="links">
            {allPosts.filter((p) => p.kind === k).map((p) => <li key={p.url}><a href={p.url} target="_blank" rel="noreferrer">{p.title}</a><span className="muted"> — {p.source}</span></li>)}
          </ul>
        </Win>
      ))}
      <Win title="blog_directory.lnk" color="var(--lilac)">
        <p className="muted small">Follow these. Beyond the weekly picks, read one new post a week and write the problem, design and trade-off in 3 lines.</p>
        {(['Global', 'India', 'Explainers'] as const).map((r) => (
          <div key={r}>
            <p className="mtitle">{r === 'Explainers' ? 'Explainers of company posts' : `${r} companies`}</p>
            <ul className="links">{blogs.filter((b) => b.region === r).map((b) => <li key={b.url}><a href={b.url} target="_blank" rel="noreferrer">{b.name}</a></li>)}</ul>
          </div>
        ))}
      </Win>
      <Win title="theory_track.txt" color="var(--yellow)">
        <p className="muted small">30 minutes every weekday at 10:30, in this order.</p>
        <ol className="links">{theory.map((t, i) => <li key={i}><b>{t.area}:</b> {t.topic}</li>)}</ol>
      </Win>
      <p className="foot">everything here is free.</p>
    </div>
  );
}

// ---------- stats ----------
function StatsView({ done, toggle, start, todayIdx, openDay }: { done: Done; toggle: (id: string) => void; start: string; todayIdx: number; openDay: (n: number) => void }) {
  const pcts = weeks.map((_, wi) => weekPct(wi, done));
  const overall = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
  return (
    <div className="stack">
      <Win title="activity.log" color="var(--mint)">
        <Activity done={done} start={start} todayIdx={todayIdx} openDay={openDay} />
      </Win>
      <div className="twocol">
        <StreakWin done={done} todayIdx={todayIdx} />
        <Win title="overall.pct" color="var(--lilac)" className="small"><span className="big">{overall}%</span></Win>
      </div>
      <Win title="weeks.bar" color="var(--blue)">
        <div className="weekgrid">
          {pcts.map((p, i) => (
            <div key={i} className="wcell"><span>w{String(i + 1).padStart(2, '0')}</span><div className="track"><div style={{ width: `${p}%` }} /></div><span className="small">{p}%</span></div>
          ))}
        </div>
      </Win>
      {weeks.filter((w) => w.checkpoint).map((w) => (
        <Win key={w.n} title={`checkpoint_m${w.month}.exe`} color="var(--pink)">
          <p className="muted small">end of week {w.n}. miss more than one? repeat that month’s weakest week.</p>
          <ul className="checks">
            {w.checkpoint!.map((c, i) => {
              const id = `cp-${w.n}-${i}`;
              return <li key={id}><label className="chk"><input type="checkbox" checked={!!done[id]} onChange={() => toggle(id)} /><span className="box" aria-hidden="true" /><span>{c}</span></label></li>;
            })}
          </ul>
        </Win>
      ))}
    </div>
  );
}

// ---------- sync ----------
const statusText: Record<SyncStatus, string> = {
  off: 'saved on this device only',
  loading: 'loading your progress…',
  saving: 'saving…',
  saved: 'saved to cloud ✓',
  not_configured: 'cloud save not set up on the server yet — saved on this device',
  offline: 'offline — saved on this device, will sync later',
};

function SyncBox({ code, setCode, status }: { code: string; setCode: (c: string) => void; status: SyncStatus }) {
  const [draft, setDraft] = useState(code);
  return (
    <div className="sync">
      <label>sync code (same on every device)
        <span className="syncrow">
          <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="a private phrase" autoComplete="off" />
          <button className="btn" onClick={() => setCode(draft.trim())} disabled={draft.trim() === code}>{code ? 'change' : 'connect'}</button>
        </span>
      </label>
      <span className={`syncstatus s-${status}`} role="status">{statusText[status]}</span>
    </div>
  );
}
