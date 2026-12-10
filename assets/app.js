// Shared behaviour for every page: theme, menu, progress, quizzes, copy buttons, highlighting, maths.
(function () {
  const COURSE = window.COURSE || { modules: [] };
  const KEY = "build-your-own-gpt:v1";

  // ---------- storage (this browser only; falls back to memory) ----------
  let mem = {};
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return mem; }
  }
  function save(state) {
    mem = state;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: keep in memory */ }
  }
  const state = load();
  state.done = state.done || {};
  state.quiz = state.quiz || {};
  window.CourseState = { state, save: () => save(state) };

  // ---------- theme ----------
  const root = document.documentElement;
  if (state.theme) root.setAttribute("data-theme", state.theme);
  const themeBtn = document.getElementById("theme-btn");
  function themeLabel() {
    const t = root.getAttribute("data-theme");
    const dark = t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    if (themeBtn) themeBtn.textContent = dark ? "Light mode" : "Dark mode";
  }
  if (themeBtn) {
    themeLabel();
    themeBtn.addEventListener("click", () => {
      const t = root.getAttribute("data-theme");
      const dark = t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
      state.theme = dark ? "light" : "dark";
      root.setAttribute("data-theme", state.theme);
      save(state);
      themeLabel();
      document.dispatchEvent(new CustomEvent("themechange"));
    });
  }

  // ---------- mobile menu ----------
  const menuBtn = document.getElementById("menu-btn");
  const nav = document.getElementById("sidenav");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); menuBtn.focus(); }
    });
  }

  // ---------- progress ----------
  function paintProgress() {
    const total = COURSE.modules.length || 1;
    const done = COURSE.modules.filter((m) => state.done[m.slug]).length;
    const line = document.querySelector(".progress-line");
    if (line) line.style.width = (100 * done) / total + "%";
    document.querySelectorAll("[data-mod]").forEach((el) => el.classList.toggle("done", !!state.done[el.getAttribute("data-mod")]));
    const count = document.getElementById("done-count");
    if (count) count.textContent = `${done} of ${total} modules done`;
    const resume = document.getElementById("resume");
    if (resume) {
      const next = COURSE.modules.find((m) => !state.done[m.slug]);
      if (done === 0) resume.textContent = "";
      else if (next) resume.innerHTML = `You've finished ${done} of ${total}. <a href="${COURSE.root}lessons/${next.slug}.html">Continue with module ${next.n}: ${next.title}</a>`;
      else resume.textContent = `You've finished all ${total} modules.`;
      const startBtn = document.getElementById("start-btn");
      if (startBtn && next && done > 0) { startBtn.href = `${COURSE.root}lessons/${next.slug}.html`; startBtn.textContent = `Continue module ${next.n}`; }
    }
  }
  paintProgress();

  const doneBtn = document.getElementById("done-btn");
  if (doneBtn) {
    const slug = doneBtn.getAttribute("data-slug");
    const label = document.getElementById("done-label");
    const paint = () => {
      const d = !!state.done[slug];
      doneBtn.textContent = d ? "Mark as not done" : "Mark module as done";
      doneBtn.classList.toggle("ghost", d);
      if (label) { label.textContent = d ? "Done. Nice work." : "When the lab runs and the quiz makes sense, mark it done."; label.classList.toggle("done-state", d); }
    };
    paint();
    doneBtn.addEventListener("click", () => {
      state.done[slug] = !state.done[slug];
      save(state); paint(); paintProgress();
    });
  }

  // ---------- quizzes ----------
  document.querySelectorAll(".quiz").forEach((quiz) => {
    const qs = quiz.querySelectorAll(".q");
    const scoreEl = quiz.querySelector(".quiz-score");
    const quizId = quiz.getAttribute("data-quiz");
    const saved = state.quiz[quizId] || {};
    function updateScore() {
      const answered = Object.keys(saved).length;
      const right = Object.values(saved).filter(Boolean).length;
      if (scoreEl) scoreEl.textContent = answered ? `${right} of ${qs.length} right on the first try${answered < qs.length ? ` (${qs.length - answered} to go)` : ""}.` : `${qs.length} questions. Pick an answer to see why it's right or wrong.`;
    }
    qs.forEach((q, qi) => {
      const buttons = q.querySelectorAll(".q-opts button");
      const why = q.querySelector(".q-why");
      const verdict = q.querySelector(".verdict");
      buttons.forEach((b) => {
        b.addEventListener("click", () => {
          const ok = b.getAttribute("data-correct") === "1";
          b.classList.add(ok ? "right" : "wrong");
          if (!(qi in saved)) { saved[qi] = ok; state.quiz[quizId] = saved; save(state); updateScore(); }
          if (verdict) verdict.textContent = ok ? "Right." : "Not quite. Try another option, or read why below.";
          if (why) why.classList.add("show");
          if (ok) buttons.forEach((x) => { x.disabled = true; if (x.getAttribute("data-correct") === "1") x.classList.add("right"); });
        });
      });
    });
    updateScore();
  });

  // ---------- copy buttons ----------
  document.querySelectorAll("pre > code").forEach((code) => {
    const pre = code.parentElement;
    if (pre.closest(".code-out")) return;
    const b = document.createElement("button");
    b.className = "copy-btn"; b.type = "button"; b.textContent = "Copy";
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(code.innerText); b.textContent = "Copied"; }
      catch (e) { b.textContent = "Select and copy"; }
      setTimeout(() => (b.textContent = "Copy"), 1500);
    });
    pre.appendChild(b);
  });

  // ---------- syntax highlighting + maths (libraries load with defer) ----------
  function whenReady(test, fn, tries = 60) {
    if (test()) return fn();
    if (tries <= 0) return;
    setTimeout(() => whenReady(test, fn, tries - 1), 100);
  }
  whenReady(() => window.hljs, () => {
    document.querySelectorAll("pre code[class*='language-']").forEach((el) => window.hljs.highlightElement(el));
  });
  whenReady(() => window.renderMathInElement, () => {
    window.renderMathInElement(document.querySelector("main") || document.body, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\(", right: "\\)", display: false },
      ],
      throwOnError: false,
    });
  });
})();
