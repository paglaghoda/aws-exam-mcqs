/* Cloud Practitioner practice exams: plain JS, no build step. */
(function () {
  "use strict";

  const SUBJ_KEY = "exam-subject";
  let SUBJ = "clf";
  try { SUBJ = localStorage.getItem(SUBJ_KEY) || "clf"; } catch (e) {}
  if (!["clf", "saa"].includes(SUBJ)) SUBJ = "clf";
  let KEY = SUBJ + "-practice-v1";
  const EXAM_SIZE = 65;
  let EXAM_MINUTES = 90, EXAM_SPLIT = { 1: 16, 2: 19, 3: 22, 4: 8 }, PASS = 700, WEIGHTS = {};
  const DCOLOR = { 1: "var(--d1)", 2: "var(--d2)", 3: "var(--d3)", 4: "var(--d4)" };
  const LETTERS = "ABCDE";

  let DATA = null, BYID = {}, timerHandle = null;
  const app = document.getElementById("app");

  // ---------- storage ----------
  function load() {
    try { return Object.assign({ seen: {}, history: [], active: null }, JSON.parse(localStorage.getItem(KEY)) || {}); }
    catch (e) { return { seen: {}, history: [], active: null }; }
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), r = s % 60; return `${m}:${String(r).padStart(2, "0")}`; };
  const domName = (d) => DATA.domains[d];
  const isMulti = (q) => q.a.length > 1;
  function status(id) { const r = S.seen[id]; if (!r) return "new"; return r.last ? "right" : "wrong"; }

  function pick(pool, n) {
    // Unseen first, then previously wrong, then the rest, each group shuffled.
    const g = { new: [], wrong: [], right: [] };
    pool.forEach((q) => g[status(q.id)].push(q));
    return [...shuffle(g.new), ...shuffle(g.wrong), ...shuffle(g.right)].slice(0, n);
  }

  function newSession(mode, questions, minutes, label) {
    const order = {};
    questions.forEach((q) => { order[q.id] = shuffle(q.o.map((_, i) => i)); });
    S.active = {
      mode, label, ids: shuffle(questions.map((q) => q.id)), order, answers: {}, flags: {}, revealed: {},
      idx: 0, start: Date.now(), duration: minutes ? minutes * 60 : null, submitted: false,
    };
    save();
    location.hash = "#/session";
  }

  function record(q, chosen) {
    const ok = sameSet(chosen, q.a);
    const r = S.seen[q.id] || { c: 0, w: 0 };
    ok ? r.c++ : r.w++;
    r.last = ok;
    S.seen[q.id] = r;
    return ok;
  }

  // ---------- views ----------
  function setNav(route) {
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#/" + route));
  }

  function viewHome() {
    const qs = DATA.questions;
    const seen = Object.keys(S.seen).length;
    const right = Object.values(S.seen).filter((r) => r.last).length;
    const wrong = seen - right;
    const active = S.active && !S.active.submitted ? S.active : null;
    const last = S.history[0];
    const domCards = [1, 2, 3, 4].map((d) => {
      const pool = qs.filter((q) => q.d === d);
      const done = pool.filter((q) => S.seen[q.id]).length;
      const ok = pool.filter((q) => S.seen[q.id] && S.seen[q.id].last).length;
      const pct = WEIGHTS[d];
      return `<div class="card mode">
        <h3><span class="dot" style="background:${DCOLOR[d]}"></span>${esc(domName(d))}</h3>
        <p>${pool.length} questions · ${pct}% of the exam<br>${done} attempted · ${ok} correct last time</p>
        <div class="bar"><i style="width:${(done / pool.length) * 100}%;background:${DCOLOR[d]}"></i></div>
        <div class="row"><button class="ghost" data-domain="${d}">Practice this domain</button></div>
      </div>`;
    }).join("");

    app.innerHTML = `
      <section class="hero">
        <div>
          <div class="row" style="margin-bottom:10px">${["clf", "saa"].map((k) => `<button class="${k === SUBJ ? "" : "ghost"}" data-subj="${k}">${k === "clf" ? "Cloud Practitioner" : "Solutions Architect"}</button>`).join("")}</div>
          <h1>${esc(DATA.name)} practice exams</h1>
          <p class="muted" style="margin:0">${qs.length} original ${esc(DATA.code)} style questions: scenario, direct and "choose two" questions, each with an explanation.</p>
        </div>
        <div class="facts">
          <div class="fact"><b>${seen}/${qs.length}</b><span>attempted</span></div>
          <div class="fact"><b>${right}</b><span>correct last time</span></div>
          <div class="fact"><b>${wrong}</b><span>to review</span></div>
        </div>
      </section>
      ${active ? `<div class="card row spread" style="margin-bottom:16px;border-color:var(--accent)">
        <div><b>Session in progress</b><div class="muted small">${esc(active.label)} · question ${active.idx + 1} of ${active.ids.length}</div></div>
        <div class="row"><button id="resume">Resume</button><button class="ghost" id="discard">Discard</button></div></div>` : ""}
      <div class="grid g2">
        <div class="card mode">
          <h3>Full mock exam</h3>
          <p>65 questions in ${EXAM_MINUTES} minutes, weighted like the real exam (${[1, 2, 3, 4].map((d) => EXAM_SPLIT[d]).join(" / ")} by domain), pass mark ${PASS}. No feedback until you submit. Questions you haven't seen come first.</p>
          <div class="row"><button id="mock">Start mock exam</button></div>
        </div>
        <div class="card mode">
          <h3>Quick quiz</h3>
          <p>A short practice round across all domains with the answer and explanation shown after each question.</p>
          <div class="row"><select id="qqn"><option>10</option><option selected>20</option><option>30</option></select><button id="quick">Start quiz</button></div>
        </div>
        <div class="card mode">
          <h3>Review my mistakes</h3>
          <p>Practice only the questions you got wrong last time. Answer one correctly and it leaves this list.</p>
          <div class="row"><button id="mist" ${wrong ? "" : "disabled"}>Review ${wrong} question${wrong === 1 ? "" : "s"}</button></div>
        </div>
        <div class="card mode">
          <h3>Custom practice</h3>
          <p>Pick domains, topics, how many questions, and whether to time yourself.</p>
          <div class="row"><a class="btn ghost" href="#/practice">Set up practice</a></div>
        </div>
      </div>
      <h2>By domain</h2>
      <div class="grid g4">${domCards}</div>
      ${last ? `<h2>Last result</h2><div class="card row spread"><div><b>${esc(last.label)}</b><div class="muted small">${new Date(last.date).toLocaleString()}</div></div>
        <div><b class="${last.pct >= 70 ? "pass" : "fail"}">${last.correct}/${last.total} · ${last.pct}%</b>${last.scaled ? ` · scaled ${last.scaled}` : ""}</div></div>` : ""}
    `;
    const $ = (id) => document.getElementById(id);
    $("mock").onclick = () => {
      const qs2 = [];
      [1, 2, 3, 4].forEach((d) => qs2.push(...pick(qs.filter((q) => q.d === d), EXAM_SPLIT[d])));
      newSession("exam", qs2, EXAM_MINUTES, "Full mock exam");
    };
    $("quick").onclick = () => newSession("practice", pick(qs, +$("qqn").value), null, "Quick quiz");
    $("mist").onclick = () => newSession("practice", shuffle(qs.filter((q) => status(q.id) === "wrong")), null, "Mistake review");
    app.querySelectorAll("[data-subj]").forEach((b) => (b.onclick = () => switchSubject(b.dataset.subj)));
    if (active) {
      $("resume").onclick = () => (location.hash = "#/session");
      $("discard").onclick = () => { S.active = null; save(); render(); };
    }
    app.querySelectorAll("[data-domain]").forEach((b) => (b.onclick = () => {
      const d = +b.dataset.domain;
      newSession("practice", pick(qs.filter((q) => q.d === d), 20), null, domName(d) + " practice");
    }));
  }

  function viewPractice() {
    const topics = {};
    DATA.questions.forEach((q) => { (topics[q.d] = topics[q.d] || {})[q.t] = ((topics[q.d] || {})[q.t] || 0) + 1; });
    app.innerHTML = `
      <h1>Custom practice</h1>
      <p class="muted">Choose what to practice. Leave every topic unticked to include all topics in the chosen domains.</p>
      <div class="card">
        ${[1, 2, 3, 4].map((d) => `
          <details style="margin-bottom:10px">
            <summary class="chk" style="display:list-item"><label class="chk" style="display:inline-flex"><input type="checkbox" class="dom" value="${d}" checked> <b>${esc(domName(d))}</b></label></summary>
            <div style="padding:4px 0 4px 26px;columns:2 220px">${Object.entries(topics[d]).sort().map(([t, n]) =>
              `<label class="chk"><input type="checkbox" class="top" data-d="${d}" value="${esc(t)}"> ${esc(t)} <span class="muted small">(${n})</span></label>`).join("")}</div>
          </details>`).join("")}
        <div class="row" style="margin-top:14px">
          <label>Questions <input type="number" id="cn" min="1" max="500" value="25" style="width:90px"></label>
          <label>Which <select id="cw"><option value="all">Unseen first</option><option value="new">Unseen only</option><option value="wrong">Wrong last time</option><option value="any">Fully random</option></select></label>
          <label>Mode <select id="cm"><option value="practice">Show answer after each</option><option value="exam">Exam style, timed</option></select></label>
        </div>
        <p class="muted small" id="cinfo"></p>
        <button id="cgo">Start</button>
      </div>`;
    const pool = () => {
      const doms = [...app.querySelectorAll(".dom:checked")].map((x) => +x.value);
      const tops = [...app.querySelectorAll(".top:checked")].map((x) => x.value);
      let p = DATA.questions.filter((q) => doms.includes(q.d) && (!tops.length || tops.includes(q.t)));
      const w = document.getElementById("cw").value;
      if (w === "new") p = p.filter((q) => status(q.id) === "new");
      if (w === "wrong") p = p.filter((q) => status(q.id) === "wrong");
      return { p, w };
    };
    const info = () => {
      const { p } = pool(); const n = Math.min(+document.getElementById("cn").value || 0, p.length);
      const timed = document.getElementById("cm").value === "exam";
      document.getElementById("cinfo").textContent = `${p.length} questions match. You'll get ${n}` + (timed ? `, with ${Math.max(1, Math.round(n * EXAM_MINUTES / EXAM_SIZE))} minutes on the clock.` : ".");
      document.getElementById("cgo").disabled = n < 1;
    };
    app.querySelectorAll("input,select").forEach((el) => (el.onchange = info));
    document.getElementById("cn").oninput = info;
    info();
    document.getElementById("cgo").onclick = () => {
      const { p, w } = pool(); const n = Math.min(+document.getElementById("cn").value, p.length);
      const qs = w === "any" ? shuffle(p).slice(0, n) : pick(p, n);
      const mode = document.getElementById("cm").value;
      newSession(mode, qs, mode === "exam" ? Math.max(1, Math.round(n * EXAM_MINUTES / EXAM_SIZE)) : null, mode === "exam" ? `Timed practice (${n})` : `Custom practice (${n})`);
    };
  }

  function viewSession() {
    const A = S.active;
    if (!A) { location.hash = "#/"; return; }
    if (A.submitted) { location.hash = "#/results"; return; }
    const id = A.ids[A.idx], q = BYID[id], order = A.order[id];
    const chosen = A.answers[id] || [];
    const revealed = A.mode === "practice" && A.revealed[id];
    const multi = isMulti(q);
    const answeredCount = A.ids.filter((x) => (A.answers[x] || []).length).length;

    const opts = order.map((oi, pos) => {
      let cls = chosen.includes(oi) ? "sel" : "";
      if (revealed) cls = q.a.includes(oi) ? "right" : chosen.includes(oi) ? "wrong" : "";
      return `<button class="opt ${cls}" data-oi="${oi}" ${revealed ? "disabled" : ""}><span class="k">${LETTERS[pos]}</span><span>${esc(q.o[oi])}</span></button>`;
    }).join("");

    let explain = "";
    if (revealed) {
      const ok = sameSet(chosen, q.a);
      const correctLetters = order.map((oi, pos) => (q.a.includes(oi) ? LETTERS[pos] : null)).filter(Boolean).join(" and ");
      explain = `<div class="explain ${ok ? "ok" : "bad"}"><b>${ok ? "Correct" : "Not quite. Answer: " + correctLetters}</b>${esc(q.e)}</div>`;
    }

    const isLast = A.idx === A.ids.length - 1;
    const needed = q.a.length;
    let primary;
    if (A.mode === "practice") {
      primary = revealed
        ? `<button id="next">${isLast ? "Finish" : "Next question →"}</button>`
        : `<span class="muted small">${multi ? `Pick ${needed - chosen.length} more` : "Pick an answer"}</span>`;
    } else {
      primary = isLast ? `<button id="submit">Submit exam</button>` : `<button id="next">Next →</button>`;
    }

    app.innerHTML = `
      <div class="examhead">
        <div><b>${esc(A.label)}</b><div class="muted small">Question ${A.idx + 1} of ${A.ids.length} · ${answeredCount} answered</div></div>
        <div class="row">
          ${A.duration ? `<span class="timer" id="timer">--:--</span>` : ""}
          ${A.mode === "exam" ? `<button class="ghost" id="submitTop">Submit</button>` : `<button class="ghost" id="endp">End</button>`}
        </div>
      </div>
      <div class="bar" style="margin-bottom:16px"><i style="width:${((A.idx + 1) / A.ids.length) * 100}%"></i></div>
      <div class="card">
        <div class="row spread">
          <span class="pill"><span class="dot" style="background:${DCOLOR[q.d]}"></span>${esc(domName(q.d))} · ${esc(q.t)}</span>
          ${A.mode === "exam" ? `<button class="ghost flagbtn ${A.flags[id] ? "on" : ""}" id="flag">⚑ ${A.flags[id] ? "Flagged" : "Flag for review"}</button>` : ""}
        </div>
        <div class="qtext">${esc(q.q)}</div>
        ${multi ? `<div class="hint" style="margin:-6px 0 12px">Select ${needed} answers.</div>` : ""}
        <div class="opts">${opts}</div>
        ${explain}
        <div class="row spread" style="margin-top:18px">
          <button class="ghost" id="prev" ${A.idx === 0 ? "disabled" : ""}>← Back</button>
          ${primary}
        </div>
      </div>
      ${A.mode === "exam" ? `<div class="card" style="margin-top:14px"><div class="row spread small"><b>Jump to question</b><span class="muted">orange = answered · dot = flagged</span></div>
        <div class="navgrid">${A.ids.map((x, i) => `<button data-go="${i}" class="${(A.answers[x] || []).length ? "ans" : ""} ${A.flags[x] ? "flag" : ""} ${i === A.idx ? "cur" : ""}">${i + 1}</button>`).join("")}</div></div>` : ""}
      <p class="muted small center" style="margin-top:14px">Keys: A–E to choose, Enter to continue, ← → to move.</p>
    `;

    app.querySelectorAll(".opt").forEach((b) => (b.onclick = () => choose(+b.dataset.oi)));
    const $ = (x) => document.getElementById(x);
    $("prev").onclick = () => move(-1);
    if ($("next")) $("next").onclick = () => (isLast ? finish() : move(1));
    if ($("check")) $("check").onclick = check;
    if ($("submit")) $("submit").onclick = confirmSubmit;
    if ($("submitTop")) $("submitTop").onclick = confirmSubmit;
    if ($("endp")) $("endp").onclick = finish;
    if ($("flag")) $("flag").onclick = () => { A.flags[id] = !A.flags[id]; save(); viewSession(); };
    app.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { A.idx = +b.dataset.go; save(); viewSession(); }));
    startTimer();
  }

  function choose(oi) {
    const A = S.active, id = A.ids[A.idx], q = BYID[id];
    if (A.mode === "practice" && A.revealed[id]) return;
    let c = (A.answers[id] || []).slice();
    if (isMulti(q)) {
      c = c.includes(oi) ? c.filter((x) => x !== oi) : c.length < q.a.length ? [...c, oi] : [...c.slice(1), oi];
    } else c = [oi];
    A.answers[id] = c;
    // Practice mode: grade as soon as enough options are picked (1, or 2 for "Choose TWO").
    if (A.mode === "practice" && c.length === q.a.length) { A.revealed[id] = true; record(q, c); }
    save(); viewSession();
  }
  function check() {
    const A = S.active, id = A.ids[A.idx], q = BYID[id];
    if ((A.answers[id] || []).length !== q.a.length) return;
    A.revealed[id] = true; record(q, A.answers[id]); save(); viewSession();
  }
  function move(d) {
    const A = S.active; const n = A.idx + d;
    if (n < 0 || n >= A.ids.length) return;
    A.idx = n; save(); viewSession(); window.scrollTo({ top: 0 });
  }
  function confirmSubmit() {
    const A = S.active;
    const un = A.ids.filter((x) => !(A.answers[x] || []).length).length;
    const fl = A.ids.filter((x) => A.flags[x]).length;
    const box = document.createElement("div");
    box.className = "card"; box.style.cssText = "margin-top:14px;border-color:var(--accent)";
    box.innerHTML = `<b>Submit now?</b><p class="muted small" style="margin:6px 0 12px">${un ? `${un} unanswered (they count as wrong). ` : "All questions answered. "}${fl ? `${fl} flagged for review.` : ""}</p>
      <div class="row"><button id="yes">Submit exam</button><button class="ghost" id="no">Keep going</button></div>`;
    const old = document.getElementById("confirmBox"); if (old) old.remove();
    box.id = "confirmBox"; app.prepend(box); window.scrollTo({ top: 0 });
    document.getElementById("yes").onclick = finish;
    document.getElementById("no").onclick = () => box.remove();
  }
  function finish() {
    const A = S.active; if (!A || A.submitted) return;
    stopTimer();
    let correct = 0; const by = {};
    const graded = A.mode === "practice" ? A.ids.filter((x) => A.revealed[x]) : A.ids;
    graded.forEach((id) => {
      const q = BYID[id], ch = A.answers[id] || [];
      const ok = A.mode === "practice" ? sameSet(ch, q.a) : record(q, ch);
      if (ok) correct++;
      by[q.d] = by[q.d] || { c: 0, n: 0 }; by[q.d].n++; if (ok) by[q.d].c++;
    });
    const total = graded.length;
    const pct = total ? Math.round((correct / total) * 100) : 0;
    A.submitted = true; A.end = Date.now();
    A.result = { correct, total, pct, by, scaled: A.mode === "exam" ? Math.round(100 + 900 * (total ? correct / total : 0)) : null };
    if (total) S.history.unshift({ date: A.end, label: A.label, mode: A.mode, correct, total, pct, scaled: A.result.scaled, by, mins: Math.round((A.end - A.start) / 60000) });
    S.history = S.history.slice(0, 100);
    save(); location.hash = "#/results";
  }

  function startTimer() {
    stopTimer();
    const A = S.active; if (!A || !A.duration) return;
    const tick = () => {
      const left = A.duration - (Date.now() - A.start) / 1000;
      const el = document.getElementById("timer");
      if (el) { el.textContent = fmtTime(left); el.classList.toggle("low", left < 300); }
      if (left <= 0) finish();
    };
    tick(); timerHandle = setInterval(tick, 1000);
  }
  function stopTimer() { if (timerHandle) clearInterval(timerHandle); timerHandle = null; }

  function viewResults() {
    const A = S.active;
    if (!A || !A.submitted) { location.hash = "#/"; return; }
    const R = A.result;
    const pass = A.mode === "exam" ? R.scaled >= PASS : R.pct >= 70;
    const filter = sessionStorage.getItem("clf-filter") || "wrong";
    const items = A.ids.filter((id) => A.mode === "exam" || A.revealed[id]).map((id, i) => ({ id, i, q: BYID[id], ch: A.answers[id] || [] }))
      .filter((x) => filter === "all" || (filter === "wrong" ? !sameSet(x.ch, x.q.a) : A.flags[x.id]));
    app.innerHTML = `
      <div class="card">
        <div class="row spread" style="align-items:flex-end">
          <div>
            <div class="muted small">${esc(A.label)} · ${Math.round((A.end - A.start) / 60000)} min</div>
            ${A.mode === "exam" ? `<div class="score ${pass ? "pass" : "fail"}">${R.scaled}</div><div class="muted small">estimated scaled score (pass mark ${PASS})</div>`
              : `<div class="score ${pass ? "pass" : "fail"}">${R.pct}%</div>`}
          </div>
          <div style="text-align:right"><b style="font-size:20px">${R.correct} / ${R.total} correct</b><div class="${pass ? "pass" : "fail"}"><b>${pass ? "Passing level" : "Below passing level"}</b></div></div>
        </div>
        <div style="margin-top:16px">${Object.keys(R.by).sort().map((d) => { const b = R.by[d]; const p = Math.round((b.c / b.n) * 100);
          return `<div class="dombar"><div class="row spread"><span><span class="dot" style="background:${DCOLOR[d]}"></span>${esc(domName(d))}</span><span>${b.c}/${b.n} · ${p}%</span></div><div class="bar"><i style="width:${p}%;background:${DCOLOR[d]}"></i></div></div>`; }).join("")}</div>
        ${A.mode === "exam" ? `<p class="muted small" style="margin-bottom:0">The real exam uses a scaled score from 100 to 1,000 and includes 15 unscored questions, so treat this as an estimate. Aim for 80%+ on mock exams.</p>` : ""}
        <div class="row" style="margin-top:14px"><a class="btn" href="#/">Back to home</a><button class="ghost" id="retry">Retry these questions</button></div>
      </div>
      <h2>Review</h2>
      <div class="row" style="margin-bottom:12px">
        ${["wrong", "flagged", "all"].filter((f) => f !== "flagged" || A.mode === "exam").map((f) => `<button class="${f === filter ? "" : "ghost"}" data-f="${f}">${{ wrong: "Wrong / skipped", flagged: "Flagged", all: "All questions" }[f]}</button>`).join("")}
      </div>
      ${items.length ? items.map(({ id, i, q, ch }) => {
        const ok = sameSet(ch, q.a);
        return `<div class="card review-item">
          <div class="row spread"><span class="tag">Q${i + 1} · ${esc(domName(q.d))} · ${esc(q.t)}</span><b class="${ok ? "pass" : "fail"}">${ok ? "Correct" : ch.length ? "Wrong" : "Skipped"}</b></div>
          <div class="qtext" style="font-size:16.5px">${esc(q.q)}</div>
          <div class="opts">${A.order[id].map((oi, pos) => `<div class="opt ${q.a.includes(oi) ? "right" : ch.includes(oi) ? "wrong" : ""}"><span class="k">${LETTERS[pos]}</span><span>${esc(q.o[oi])}</span></div>`).join("")}</div>
          <div class="explain ${ok ? "ok" : "bad"}">${esc(q.e)}</div></div>`;
      }).join("") : `<p class="muted">Nothing to show here${filter === "wrong" ? ". Every question was answered correctly." : "."}</p>`}
    `;
    app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { sessionStorage.setItem("clf-filter", b.dataset.f); viewResults(); }));
    document.getElementById("retry").onclick = () => {
      const qs = A.ids.map((x) => BYID[x]);
      newSession(A.mode, qs, A.duration ? A.duration / 60 : null, A.label + " (retry)");
    };
  }

  function viewHistory() {
    const H = S.history;
    app.innerHTML = `
      <h1>History</h1>
      <p class="muted">Results are saved in this browser only.</p>
      ${H.length ? `<div class="card" style="overflow-x:auto"><table><tr><th>Date</th><th>Session</th><th>Score</th><th>Scaled</th><th>Time</th></tr>
        ${H.map((h) => `<tr><td>${new Date(h.date).toLocaleDateString()} ${new Date(h.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td><td>${esc(h.label)}</td>
        <td class="${h.pct >= 70 ? "pass" : "fail"}"><b>${h.correct}/${h.total}</b> (${h.pct}%)</td><td>${h.scaled || "–"}</td><td>${h.mins} min</td></tr>`).join("")}</table></div>` : `<div class="card muted">No sessions yet. Start a mock exam or a quick quiz from the home page.</div>`}
      <h2>Reset</h2>
      <div class="card row spread"><span class="muted">Clear all progress, mistakes and history on this device.</span><button class="ghost" id="reset">Reset progress</button></div>`;
    document.getElementById("reset").onclick = (e) => {
      if (e.target.dataset.sure) { S = { seen: {}, history: [], active: null }; save(); render(); }
      else { e.target.dataset.sure = "1"; e.target.textContent = "Click again to confirm"; }
    };
  }

  // ---------- router ----------
  function render() {
    stopTimer();
    const route = (location.hash.replace(/^#\/?/, "") || "").split("?")[0];
    setNav(route);
    ({ "": viewHome, practice: viewPractice, session: viewSession, results: viewResults, history: viewHistory }[route] || viewHome)();
  }

  document.addEventListener("keydown", (e) => {
    if (!location.hash.startsWith("#/session") || !S.active || S.active.submitted) return;
    if (e.target.matches("input,select,textarea")) return;
    const A = S.active, id = A.ids[A.idx];
    const k = e.key.toUpperCase();
    const pos = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : "12345".indexOf(e.key);
    if (pos >= 0 && pos < A.order[id].length) { choose(A.order[id][pos]); e.preventDefault(); }
    else if (e.key === "ArrowRight") move(1);
    else if (e.key === "ArrowLeft") move(-1);
    else if (e.key === "Enter") { const b = document.getElementById("check") || document.getElementById("next"); if (b && !b.disabled) b.click(); }
  });

  // theme
  const themeKey = "clf-theme";
  const applyTheme = (t) => document.documentElement.setAttribute("data-theme", t);
  applyTheme(localStorage.getItem(themeKey) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  document.getElementById("themeBtn").onclick = () => {
    const t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(t); localStorage.setItem(themeKey, t);
  };

  function loadSubject(k) {
    return fetch(k + ".json").then((r) => r.json()).then((d) => {
      SUBJ = k; KEY = k + "-practice-v1"; DATA = d; BYID = {};
      d.questions.forEach((q) => (BYID[q.id] = q));
      EXAM_MINUTES = d.minutes; EXAM_SPLIT = d.split; PASS = d.pass; WEIGHTS = d.weights;
      S = load();
      try { localStorage.setItem(SUBJ_KEY, k); } catch (e) {}
      document.querySelector(".brand strong").textContent = d.name;
      document.querySelector(".brand small").textContent = d.code + " practice";
      document.title = d.name + " Practice Exams";
    });
  }
  function switchSubject(k) {
    if (k === SUBJ) return;
    app.innerHTML = `<p class="muted center">Loading questions…</p>`;
    loadSubject(k).then(() => { if (location.hash && location.hash !== "#/") location.hash = "#/"; else render(); });
  }
  loadSubject(SUBJ).then(() => {
    window.addEventListener("hashchange", render);
    render();
  }).catch(() => { app.innerHTML = `<p class="center">Could not load questions. Refresh the page to try again.</p>`; });
})();
