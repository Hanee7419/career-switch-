// Builds the course data from content/**/*.md into data/index.json and data/lessons/<id>.json.
// Run from this folder: npm install && node build.mjs
// Lesson format: front matter (id, title, minutes, summary, keywords), then Markdown.
// Special sections: "## Try it" (list -> checkboxes), "## Check yourself" (**Q:** / **A:** pairs),
// "## Go deeper" (links). Obsidian-style callouts (> [!tip] Title) and ```flow blocks are supported.

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import hljs from 'highlight.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'content');
const OUT = join(ROOT, 'data');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function flowHtml(src) {
  const rows = src.split('\n').map(l => l.trim()).filter(Boolean).map(line => {
    const steps = line.split('->').map(s => s.trim()).filter(Boolean).map(s => {
      const [label, ...rest] = s.split('|');
      const sub = rest.join('|').trim();
      return `<span class="flow-step">${esc(label.trim())}${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
    });
    return `<div class="flow-row">${steps.join('<span class="flow-arrow" aria-hidden="true">→</span>')}</div>`;
  });
  return `<div class="flow" role="img" aria-label="${esc(src.replace(/\n/g, '; '))}">${rows.join('')}</div>`;
}

const marked = new Marked({ gfm: true });
marked.use({
  renderer: {
    code({ text, lang }) {
      const l = (lang || '').trim().split(/\s+/)[0].toLowerCase();
      if (l === 'flow') return flowHtml(text);
      let html;
      if (l && hljs.getLanguage(l)) html = hljs.highlight(text, { language: l, ignoreIllegals: true }).value;
      else html = esc(text);
      const label = l && l !== 'text' && l !== 'plaintext' ? `<span class="code-lang">${esc(l)}</span>` : '';
      return `<div class="code">${label}<pre><code class="hljs${l ? ' lang-' + esc(l) : ''}">${html}</code></pre></div>\n`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const ext = /^https?:\/\//.test(href);
      return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
    },
    html(token) {
      // Lessons are Markdown: only the callout wrappers produced by callouts() may pass through as HTML.
      // Anything else that looks like a tag (e.g. "Saved: <title>") is shown as text, so it can't break the page.
      const t = token.text.trim();
      if (/^<div class="callout c-[a-z]+"><div class="callout-title">[^<]*<\/div>$/.test(t) || t === '</div>') return token.text;
      return esc(token.text);
    },
    table(token) {
      // wrap tables so they scroll sideways on phones
      const header = token.header.map((c, i) => `<th${token.align[i] ? ` style="text-align:${token.align[i]}"` : ''}>${this.parser.parseInline(c.tokens)}</th>`).join('');
      const body = token.rows.map(r => '<tr>' + r.map((c, i) => `<td${token.align[i] ? ` style="text-align:${token.align[i]}"` : ''}>${this.parser.parseInline(c.tokens)}</td>`).join('') + '</tr>').join('');
      return `<div class="tablewrap"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>\n`;
    }
  }
});

// Obsidian-style callouts: a blockquote whose first line is [!type] Title
function callouts(md) {
  const lines = md.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^>\s*\[!(\w+)\]\s*(.*)$/);
    if (!m) { out.push(lines[i]); continue; }
    const type = m[1].toLowerCase();
    const title = m[2] || { tip: 'Tip', note: 'Note', warning: 'Watch out', example: 'Example', info: 'Good to know', analogy: 'Picture it', bot: 'In your bot', mistake: 'Common mistake' }[type] || type;
    const body = [];
    while (i + 1 < lines.length && /^>/.test(lines[i + 1])) { i++; body.push(lines[i].replace(/^>\s?/, '')); }
    out.push('', `<div class="callout c-${type}"><div class="callout-title">${esc(title)}</div>`, '', ...body, '', '</div>', '');
  }
  return out.join('\n');
}

function frontMatter(src, file) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error('No front matter in ' + file);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^(\w+):\s*(.*)$/);
    if (k) meta[k[1]] = k[2].trim().replace(/^"(.*)"$/, '$1');
  }
  return { meta, body: src.slice(m[0].length) };
}

function splitSections(body) {
  const parts = { main: [], try: null, check: null, deeper: null };
  let cur = 'main';
  for (const line of body.split('\n')) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      const t = h[1].toLowerCase();
      if (t === 'try it') { cur = 'try'; parts.try = []; continue; }
      if (t === 'check yourself') { cur = 'check'; parts.check = []; continue; }
      if (t === 'go deeper') { cur = 'deeper'; parts.deeper = []; continue; }
      cur = 'main';
    }
    parts[cur].push(line);
  }
  return parts;
}

function listItems(md) {
  // top-level list items (numbered or bulleted); continuation lines are indented
  const items = [];
  let cur = null;
  for (const line of md.split('\n')) {
    const m = line.match(/^(?:\d+[.)]|[-*])\s+(.*)$/);
    if (m) { if (cur) items.push(cur); cur = [m[1]]; }
    else if (cur && (/^\s+\S/.test(line) || line.trim() === '')) cur.push(line.replace(/^ {2,4}/, ''));
    else if (cur && line.trim()) cur.push(line);
  }
  if (cur) items.push(cur);
  return items.map(l => l.join('\n').trim()).filter(Boolean);
}

function quizPairs(md) {
  const pairs = [];
  const chunks = md.split(/^\*\*Q:\*\*\s*/m).slice(1);
  for (const c of chunks) {
    const [q, ...a] = c.split(/^\*\*A:\*\*\s*/m);
    if (!a.length) throw new Error('Question without answer: ' + q.slice(0, 60));
    pairs.push({ q: marked.parse(q.trim()), a: marked.parse(a.join('').trim()) });
  }
  return pairs;
}

const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();

const modules = JSON.parse(readFileSync(join(CONTENT, 'modules.json'), 'utf8'));
rmSync(join(OUT, 'lessons'), { recursive: true, force: true });
mkdirSync(join(OUT, 'lessons'), { recursive: true });

const problems = [];
let totalWords = 0, totalLessons = 0;
const index = { generatedAt: new Date().toISOString(), modules: [] };

for (const mod of modules) {
  const dir = join(CONTENT, mod.dir);
  let files = [];
  try { files = readdirSync(dir).filter(f => f.endsWith('.md')).sort(); } catch { problems.push(`missing folder ${mod.dir}`); }
  const lessons = [];
  for (const f of files) {
    const src = readFileSync(join(dir, f), 'utf8');
    const { meta, body } = frontMatter(src, f);
    const s = splitSections(callouts(body));
    const html = marked.parse(s.main.join('\n'));
    const tasks = s.try ? listItems(s.try.join('\n')).map(t => marked.parse(t)) : [];
    const quiz = s.check ? quizPairs(s.check.join('\n')) : [];
    const deeper = s.deeper ? marked.parse(s.deeper.join('\n')) : '';
    const words = plain(html).split(' ').length + plain(tasks.join(' ')).split(' ').length;
    totalWords += words; totalLessons++;
    if (!meta.id || !meta.title) problems.push(`${f}: missing id/title`);
    if (tasks.length < 1) problems.push(`${meta.id}: no Try it tasks`);
    if (quiz.length < 2) problems.push(`${meta.id}: fewer than 2 quiz questions`);
    if (!deeper) problems.push(`${meta.id}: no Go deeper links`);
    for (const m of (deeper + html).matchAll(/href="(http:[^"]+)"/g)) problems.push(`${meta.id}: insecure link ${m[1]}`);
    const headings = [...html.matchAll(/<h[23][^>]*>(.*?)<\/h[23]>/g)].map(x => plain(x[1]));
    writeFileSync(join(OUT, 'lessons', meta.id + '.json'), JSON.stringify({ id: meta.id, html, tasks, quiz, deeper }));
    lessons.push({
      id: meta.id, title: meta.title, summary: meta.summary || '', minutes: +meta.minutes || Math.ceil(words / 170) + 10,
      words, tasks: tasks.length, quiz: quiz.length,
      search: [meta.title, meta.summary, meta.keywords, ...headings].filter(Boolean).join(' · ')
    });
  }
  index.modules.push({ id: mod.id, n: mod.n, title: mod.title, blurb: mod.blurb, stage: mod.stage, lessons });
}

writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
console.log(`Built ${totalLessons} lessons, ${totalWords.toLocaleString()} words, ${index.modules.length} modules.`);
for (const m of index.modules) console.log(`  ${m.id} ${m.title}: ${m.lessons.length} lessons`);
if (problems.length) { console.log('\nProblems:'); for (const p of problems) console.log('  - ' + p); process.exitCode = 1; }
