// Diagnostic assessments built from published Question Bank questions. Results are kept in users/{uid}/results.
(() => {
  const SECTIONS = {
    rw: { name: 'Reading and Writing', seconds: 71, domains: ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions'] },
    math: { name: 'Math', seconds: 95, domains: ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry'] }
  };
  const TYPES = { rw: ['Reading and Writing diagnostic', ['rw']], math: ['Math diagnostic', ['math']], full: ['Complete diagnostic', ['rw', 'math']] };
  const PER_DOMAIN = 5, LABEL = 'SAT Mastery diagnostic result, not an official or predicted SAT score.';
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const rich = (parent, text) => { const d = el('div', '', undefined, parent); SM.rich(d, text); return d; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const key = () => `sat_diag_${SM.uid()}`;
  let run = null, timer = null, body, title, clockEl, owner = '';

  const keep = () => { try { localStorage.setItem(key(), JSON.stringify(run)); } catch (e) { /* storage full or blocked */ } };
  const stored = () => { try { return JSON.parse(localStorage.getItem(key())); } catch (e) { return null; } };
  const drop = () => { run = null; try { localStorage.removeItem(key()); } catch (e) { /* blocked */ } };
  function close() { clearInterval(timer); document.getElementById('smDiag')?.remove(); }
  function frame(heading) {
    clearInterval(timer);
    if (!document.getElementById('smDiag')) {
      const root = el('div', '', undefined, document.body); root.id = 'smDiag'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Diagnostic assessment');
      const head = el('header', '', undefined, root); title = el('strong', '', '', head); clockEl = el('strong', '', '', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    title.textContent = heading; clockEl.textContent = ''; body.replaceChildren();
  }
  const published = async () => (await SM.getDocs(SM.query(SM.collection(SM.db, 'questions'), SM.where('status', '==', 'published')))).docs.map(d => ({ ...d.data(), id: d.id }));

  // Up to five per domain, taking easy, medium and hard in turn
  function pick(all, section) {
    return SECTIONS[section].domains.flatMap(domain => {
      const groups = ['easy', 'medium', 'hard'].map(level => all.filter(q => q.section === section && q.domain === domain && (q.difficulty || 'medium') === level).sort(() => Math.random() - 0.5));
      const chosen = [];
      while (chosen.length < PER_DOMAIN && groups.some(g => g.length)) groups.forEach(g => { if (g.length && chosen.length < PER_DOMAIN) chosen.push(g.shift()); });
      return chosen;
    });
  }

  async function open() {
    if (!SM.uid()) return;
    owner = SM.uid(); frame('Diagnostic assessments');
    el('p', '', 'Loading…', body);
    let all, past;
    try {
      [all, past] = await Promise.all([published(), SM.getDocs(SM.collection(SM.db, 'users', owner, 'results')).then(s => s.docs.map(d => d.data()).filter(r => r.kind === 'diagnostic'))]);
    } catch (e) { body.replaceChildren(); el('p', '', 'Could not load. Check your connection.', body); btn(body, 'Try again', open); return; }
    if (SM.uid() !== owner || !document.getElementById('smDiag')) return;
    body.replaceChildren();
    el('p', 'sm-dim', `${LABEL} Each section has its own timer, which keeps running if you leave. An unfinished attempt can be resumed on this device.`, body);
    const saved = stored();
    if (saved) {
      const c = card(body, `Unfinished: ${TYPES[saved.type][0]}`);
      btn(c, 'Resume', () => { run = saved; step(); }, true);
      btn(c, 'Discard', () => { if (confirm('Discard this unfinished attempt?')) { drop(); open(); } });
    }
    const grid = el('div', 'sm-two', undefined, body);
    Object.entries(TYPES).forEach(([type, [name, sections]]) => {
      const c = card(grid, name), sets = sections.map(s => ({ section: s, questions: pick(all, s) })).filter(s => s.questions.length);
      sections.forEach(s => SECTIONS[s].domains.forEach(d => el('div', 'sm-dim', `${d}: ${Math.min(PER_DOMAIN, all.filter(q => q.section === s && q.domain === d).length)} questions`, c)));
      const total = sets.reduce((a, s) => a + s.questions.length, 0), minutes = sets.reduce((a, s) => a + Math.ceil(s.questions.length * SECTIONS[s.section].seconds / 60), 0);
      el('p', '', total ? `${total} questions, ${minutes} minutes` : 'No published questions yet.', c);
      if (total && sets.length === sections.length) btn(c, 'Start', () => {
        if (stored() && !confirm('Starting a new attempt discards your unfinished one. Continue?')) return;
        run = { id: `diag_${Date.now()}`, type, at: 0, i: 0, ends: 0, used: [], answers: {}, flags: {}, sections: sets.map(s => ({ section: s.section, ids: s.questions.map(q => q.id) })) };
        keep(); step(all);
      }, true);
    });
    history(past);
  }

  function endSection() {
    const s = run.sections[run.at], limit = s.ids.length * SECTIONS[s.section].seconds * 1000;
    run.used[run.at] = Math.round(Math.min(limit, limit - (run.ends - Date.now())) / 1000);
    run.at++; run.i = 0; run.ends = 0; run.review = false; keep(); step();
  }
  let cache = [];
  async function step(all) {
    if (all) cache = all;
    if (!cache.length) { try { cache = await published(); } catch (e) { return open(); } }
    if (!run || SM.uid() !== owner) return;
    const s = run.sections[run.at];
    if (!s) return finish();
    const info = SECTIONS[s.section], qs = s.ids.map(id => cache.find(q => q.id === id)).filter(Boolean);
    if (!qs.length) { run.ends = Date.now(); return endSection(); }
    frame(info.name);
    if (!run.ends) {
      const c = card(body, info.name), seconds = s.ids.length * info.seconds;
      el('p', '', `${qs.length} questions, ${Math.ceil(seconds / 60)} minutes. The timer starts when you press Start section.`, c);
      btn(c, 'Start section', () => { run.ends = Date.now() + seconds * 1000; keep(); step(); }, true);
      return;
    }
    if (Date.now() >= run.ends) return endSection();
    const tick = () => { const left = Math.max(0, Math.ceil((run.ends - Date.now()) / 1000)); clockEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (!left) endSection(); };
    tick(); timer = setInterval(tick, 1000);
    const go = (n) => { run.i = n; run.review = false; keep(); step(); };
    const nav = el('div', 'dg-nav', undefined, body);
    qs.forEach((q, n) => {
      const done = !!run.answers[q.id], b = el('button', done ? 'done' : '', `${n + 1}${run.flags[q.id] ? ' ⚑' : ''}`, nav);
      b.setAttribute('aria-label', `Question ${n + 1}, ${done ? 'answered' : 'unanswered'}${run.flags[q.id] ? ', marked for review' : ''}`);
      b.setAttribute('aria-current', !run.review && n === run.i); b.onclick = () => go(n);
    });
    const submit = () => {
      const blank = qs.filter(q => !run.answers[q.id]).length;
      if (confirm(`${blank} unanswered. ${run.at === run.sections.length - 1 ? 'Submit the assessment?' : 'Submit this section? You cannot return to it.'}`)) endSection();
    };
    if (run.review) {
      const c = card(body, 'Check your work');
      el('p', '', `${qs.filter(q => run.answers[q.id]).length} answered, ${qs.filter(q => !run.answers[q.id]).length} unanswered, ${qs.filter(q => run.flags[q.id]).length} marked for review.`, c);
      btn(c, 'Back to questions', () => go(run.i)); btn(c, run.at === run.sections.length - 1 ? 'Submit assessment' : 'Submit section', submit, true);
      return;
    }
    const q = qs[run.i] || qs[0], cols = el('div', q.passage ? 'dg-cols two' : 'dg-cols', undefined, body);
    if (q.passage) rich(card(cols), q.passage);
    const side = card(cols);
    el('h3', '', `Question ${run.i + 1} of ${qs.length}`, side); rich(side, q.prompt);
    if (q.type === 'mc') q.choices.forEach((text, n) => {
      const letter = 'ABCD'[n], b = el('button', 'dg-choice', undefined, side);
      b.setAttribute('aria-pressed', run.answers[q.id] === letter); el('b', '', letter, b); rich(b, text);
      b.onclick = () => { if (Date.now() < run.ends) run.answers[q.id] = letter; keep(); step(); };
    });
    else { const i = el('input', '', undefined, side); i.setAttribute('aria-label', 'Your answer'); i.maxLength = 100; i.value = run.answers[q.id] || ''; i.oninput = () => { if (Date.now() < run.ends) { run.answers[q.id] = i.value; keep(); } }; }
    const row = el('div', '', undefined, body);
    btn(row, 'Previous', () => go(Math.max(0, run.i - 1))).disabled = run.i === 0;
    btn(row, run.flags[q.id] ? 'Unmark' : 'Mark for review', () => { run.flags[q.id] = !run.flags[q.id]; keep(); step(); });
    btn(row, 'Next', () => { if (run.i < qs.length - 1) go(run.i + 1); else { run.review = true; keep(); step(); } }, true);
    btn(row, 'Review and submit', () => { run.review = true; keep(); step(); });
  }

  const tally = (list) => ({ n: list.length, right: list.filter(x => x.right).length, blank: list.filter(x => !x.answer).length, pct: list.length ? Math.round(100 * list.filter(x => x.right).length / list.length) : 0 });
  const summary = (list) => list.length ? `${tally(list).pct}% (${tally(list).right} of ${list.length})` : 'not tested';
  let busy = false;
  async function finish() {
    if (busy) return;
    busy = true; frame('Scoring'); el('p', '', 'Scoring your answers…', body);
    const mine = run, uid = owner;
    try {
      const qs = mine.sections.flatMap(s => s.ids).map(id => cache.find(q => q.id === id)).filter(Boolean);
      const items = await Promise.all(qs.map(async q => {
        const answer = mine.answers[q.id] || '';
        await SM.setDoc(SM.doc(SM.db, 'attempts', uid, 'answers', q.id), { answer, at: SM.serverTimestamp() });
        const k = (await SM.getDoc(SM.doc(SM.db, 'answerKeys', q.id))).data();
        const clean = (v) => String(v).trim().toLowerCase();
        return { id: q.id, section: q.section, domain: q.domain, skill: q.skill || '', difficulty: q.difficulty || 'medium', type: q.type, passage: q.passage || '', prompt: q.prompt, choices: q.choices || [], answer, correct: k.answer, explanation: k.explanation || '', flagged: !!mine.flags[q.id], right: k.answer.split(',').map(clean).includes(clean(answer)) };
      }));
      let review = items;
      if (new Blob([JSON.stringify(review)]).size > 800000) review = items.map(x => ({ ...x, passage: '(passage too large to keep)' }));
      const result = { kind: 'diagnostic', type: mine.type, title: TYPES[mine.type][0], rw: summary(items.filter(x => x.section === 'rw')), math: summary(items.filter(x => x.section === 'math')), seconds: mine.used.reduce((a, b) => a + (b || 0), 0), review };
      await SM.setDoc(SM.doc(SM.db, 'users', uid, 'results', mine.id), { ...result, at: SM.serverTimestamp() });
      items.forEach(x => SM.record(x, x.answer, { answer: x.correct, explanation: x.explanation }, x.right, 'diagnostic', `${mine.id}_${x.id}`));
      drop(); report({ ...result, at: null });
    } catch (e) {
      console.warn('Diagnostic scoring failed:', e);
      frame('Not scored yet'); el('p', '', 'Your answers are kept on this device. Check your connection, then try again.', body);
      btn(body, 'Try again', finish, true); btn(body, 'Back', open);
    } finally { busy = false; }
  }

  function report(r) {
    frame(r.title);
    const items = r.review, t = tally(items);
    el('p', 'sm-dim', LABEL, body);
    const stats = el('div', 'sm-grid', undefined, body);
    [['Total questions', t.n], ['Correct', t.right], ['Incorrect', t.n - t.right - t.blank], ['Unanswered', t.blank], ['Accuracy', t.pct + '%'], ['Time spent', `${Math.floor(r.seconds / 60)}m ${r.seconds % 60}s`]]
      .forEach(([label, value]) => { const c = card(stats); el('div', 'sm-dim', label, c); el('div', 'sm-big', String(value), c); });
    const two = el('div', 'sm-two', undefined, body);
    const table = (heading, field, names) => {
      const c = card(two, heading);
      names.forEach(name => {
        const list = items.filter(x => x[field] === name); if (!list.length) return;
        el('div', 'sm-row', `${SECTIONS[name]?.name || name}: ${summary(list)}`, c);
        el('i', '', undefined, el('div', 'sm-bar', undefined, c)).style.width = tally(list).pct + '%';
      });
    };
    table('By section', 'section', ['rw', 'math']);
    table('By domain', 'domain', [...SECTIONS.rw.domains, ...SECTIONS.math.domains]);
    table('By skill', 'skill', [...new Set(items.map(x => x.skill).filter(Boolean))]);
    table('By difficulty', 'difficulty', ['easy', 'medium', 'hard']);
    const rec = card(body, 'What to do next');
    el('p', 'sm-dim', 'Strong is 80% or more, weak is under 60%. A domain with fewer than 3 questions is too small a sample to judge strength.', rec);
    const weak = [];
    [...new Set(items.map(x => x.domain))].forEach(d => {
      const s = tally(items.filter(x => x.domain === d));
      const label = s.pct < 60 ? 'Weak' : s.pct < 80 ? 'Needs more practice' : s.n < 3 ? 'Too few questions to judge' : 'Strong';
      const row = el('div', 'sm-row', `${d}: ${label}`, rec);
      if (s.pct < 80) { weak.push(d); btn(row, 'Practise', async () => { close(); await goTo('set'); const pickDomain = document.getElementById('pDomain'); if (pickDomain) { pickDomain.value = d; window.startPractice(); } }); }
    });
    if (weak.length) btn(rec, 'Add to my study plan', async (e) => {
      const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const tasks = Object.fromEntries(weak.slice(0, 3).map((name, n) => [n ? `diag${n}` : 'practice', { title: `Practise ${name}`, page: 'set', min: 15, done: false }]));
      try { await SM.setDoc(SM.doc(SM.db, 'goals', SM.uid()), { focus: weak, days: { [today]: { tasks } } }, { merge: true }); e.target.textContent = 'Added to your study plan'; e.target.disabled = true; }
      catch (err) { e.target.textContent = 'Not saved. Try again'; }
    }, true);
    const rev = card(body, 'Review answers');
    items.forEach((x, n) => {
      const d = el('details', 'sm-row', undefined, rev); d.style.display = 'block';
      el('summary', '', `${n + 1}. ${x.right ? '✓ Correct' : x.answer ? '✗ Incorrect' : '○ Unanswered'}${x.flagged ? ', marked for review' : ''} (${x.domain})`, d);
      d.ontoggle = () => {
        if (!d.open || d.childElementCount > 1) return;
        if (x.passage) rich(d, x.passage); rich(d, x.prompt);
        x.choices.forEach((c, k) => rich(d, `${'ABCD'[k]}. ${c}`));
        el('p', '', `Your answer: ${x.answer || 'none'}. Correct answer: ${x.correct}`, d); rich(d, x.explanation);
      };
    });
    btn(body, 'All diagnostics', open);
  }

  function history(past) {
    const c = card(body, 'Your previous attempts');
    if (!past.length) return el('p', 'sm-dim', 'No attempts yet.', c);
    past.sort((a, b) => (a.at?.seconds || 0) - (b.at?.seconds || 0));
    past.map((r, n) => {
      const before = past.slice(0, n).filter(p => p.type === r.type).at(-1), now = tally(r.review).pct;
      return [r, now, before ? now - tally(before.review).pct : null];
    }).reverse().forEach(([r, now, change]) => {
      el('div', 'sm-row', `${r.at?.toDate?.().toLocaleDateString() || ''} ${r.title}: ${now}%${change === null ? '' : `, ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)} points`}`, c);
      el('i', '', undefined, el('div', 'sm-bar', undefined, c)).style.width = now + '%';
      btn(c, 'Open report', () => report(r));
    });
    el('p', 'sm-dim', 'Attempts use different questions, so compare them as a guide only.', c);
  }

  // Keeps the page's vocabulary keyboard shortcuts from acting behind the test
  addEventListener('keydown', e => { if (document.getElementById('smDiag')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMDiagnostic = { open, close, reset() { close(); run = null; cache = []; owner = ''; } };
})();
