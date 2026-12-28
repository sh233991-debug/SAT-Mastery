// Performance Analytics: every figure is calculated from the signed-in student's saved records.
(() => {
  const DOMAINS = { rw: ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions'], math: ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry'] };
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const pct = (right, total) => total ? Math.round(100 * right / total) : null;
  const clean = (v) => String(v ?? '').trim().toLowerCase();
  const isRight = (x) => x.right ?? clean(x.correct).split(',').map(clean).includes(clean(x.answer));
  const rate = (rows) => ({ n: rows.length, right: rows.filter(r => r.correct).length, pct: pct(rows.filter(r => r.correct).length, rows.length) });
  const text = (r) => r.n ? `${r.pct}% (${r.right} of ${r.n})` : 'No data';

  // Pure calculation, kept separate so it can be tested with known data
  function compute({ history = [], results = [], goal = {} }, { source = '', days = 0, now = Date.now() } = {}) {
    const at = (r) => (r.at?.seconds || 0) * 1000;
    const blankIds = new Set(results.flatMap(r => (r.review || []).filter(x => x.id && !x.answer).map(x => `${r.docId}_${x.id}`)));
    const seen = new Set();
    const unique = history.filter(r => { const k = r.qid && r.at?.seconds ? `${r.source}|${r.qid}|${r.at.seconds}` : r.docId; if (seen.has(k)) return false; seen.add(k); return true; })
      .filter(r => (!source || r.source === source) && (!days || at(r) >= now - days * 86400000));
    const rows = unique.filter(r => !r.blank && !blankIds.has(r.docId));
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const end = now - (7 - i) * 7 * 86400000, list = rows.filter(r => at(r) > end - 7 * 86400000 && at(r) <= end), timed = list.filter(r => r.seconds > 0);
      return { label: new Date(end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), ...rate(list), seconds: timed.length ? Math.round(timed.reduce((a, r) => a + r.seconds, 0) / timed.length) : null };
    });
    const sessions = [...new Set(rows.filter(r => r.source === 'practice' && r.session).map(r => r.session))].sort().reverse()
      .map(id => ({ id, ...rate(rows.filter(r => r.session === id)) }));
    // Assessments: correct out of all questions asked, so unanswered ones count in every attempt alike
    const assessed = results.filter(r => r.review?.length).map(r => ({ ...r, total: r.review.length, right: r.review.filter(isRight).length, blank: r.review.filter(x => !x.answer).length }))
      .map(r => ({ ...r, pct: pct(r.right, r.total) })).sort((a, b) => at(a) - at(b));
    const withChange = assessed.map((r, i) => {
      const before = assessed.slice(0, i).filter(p => r.kind === 'diagnostic' ? p.kind === 'diagnostic' && p.type === r.type : !p.kind && p.testId === r.testId).at(-1);
      return { ...r, change: before ? r.pct - before.pct : null };
    }).reverse();
    return { rows, total: rows.length, unanswered: unique.length - rows.length, overall: rate(rows), weeks, sessions,
      diagnostics: withChange.filter(r => r.kind === 'diagnostic'), mocks: withChange.filter(r => !r.kind),
      minutes: Object.entries(goal.time || {}).filter(([d]) => !days || new Date(d).getTime() >= now - days * 86400000).reduce((a, [, m]) => a + m, 0) };
  }
  function reviewEffect(history, mistakes) {
    return [...new Set(mistakes.filter(m => m.reviewedAt && m.skill).map(m => m.skill))].map(skill => {
      const first = Math.min(...mistakes.filter(m => m.skill === skill && m.reviewedAt).map(m => m.reviewedAt)) / 1000;
      const list = history.filter(h => h.skill === skill && h.at?.seconds && !h.blank);
      const before = rate(list.filter(h => h.at.seconds < first)), after = rate(list.filter(h => h.at.seconds > first));
      return before.n >= 3 && after.n >= 3 ? { skill, before, after } : null;
    }).filter(Boolean);
  }

  let cache = null, body, filters = { source: '', days: 0 }, turn = 0;
  const close = () => document.getElementById('smStats')?.remove();
  function frame() {
    if (!document.getElementById('smStats')) {
      const root = el('div', '', undefined, document.body); root.id = 'smStats'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Performance analytics');
      const head = el('header', '', undefined, root); el('strong', '', 'Performance analytics', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    body.replaceChildren();
  }
  async function open(fresh) {
    const uid = SM.uid(); if (!uid) return;
    const mine = ++turn; frame();
    if (fresh || !cache || cache.uid !== uid || Date.now() - cache.time > 60000) {
      el('p', '', 'Loading…', body);
      const list = async (name) => (await SM.getDocs(SM.collection(SM.db, 'users', uid, name))).docs.map(d => ({ ...d.data(), docId: d.id }));
      try {
        const [history, results, mistakes, goal] = await Promise.all([list('history'), list('results'), list('mistakes'), SM.getDoc(SM.doc(SM.db, 'goals', uid)).then(s => s.data() || {})]);
        if (mine !== turn || SM.uid() !== uid) return;
        cache = { uid, time: Date.now(), history, results, mistakes, goal };
      } catch (e) { console.warn(e); if (mine !== turn) return; frame(); el('p', '', 'Could not load your records. Check your connection.', body); btn(body, 'Try again', () => open(true)); return; }
      if (!document.getElementById('smStats')) return;
    }
    draw();
  }
  function meter(parent, label, value, shown) {
    el('div', 'sm-row', `${label}: ${shown}`, parent);
    el('i', '', undefined, el('div', 'sm-bar', undefined, parent)).style.width = Math.min(100, value || 0) + '%';
  }
  function draw() {
    frame();
    const s = compute(cache, filters), top = el('div', 'sm-grid', undefined, body);
    const select = (label, key, options) => {
      const pick = el('select', '', undefined, el('label', '', label, top));
      options.forEach(([v, t]) => { el('option', '', t, pick).value = v; });
      pick.value = filters[key]; pick.onchange = () => { filters[key] = key === 'days' ? Number(pick.value) : pick.value; draw(); };
    };
    select('Source', 'source', [['', 'All sources'], ['practice', 'Practice'], ['test', 'Mock exams'], ['diagnostic', 'Diagnostics'], ['vocab', 'Vocabulary']]);
    select('Period', 'days', [[0, 'All time'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]);
    btn(el('div', '', undefined, top), 'Refresh', () => open(true));
    el('p', 'sm-dim', 'SAT Mastery practice data only. These are not official SAT scores.', body);
    const stats = el('div', 'sm-grid', undefined, body), week = s.weeks.at(-1);
    [['Questions attempted', s.total, `${s.unanswered} left unanswered`], ['Accuracy', s.overall.n ? s.overall.pct + '%' : 'No data', 'Of answered questions'],
      ['Practice sessions', s.sessions.length, 'With at least one answer'], ['Study time', `${(s.minutes / 60).toFixed(1)} h`, 'Active site time, all sources'],
      ['Mock exams', s.mocks.length, 'Completed, all time'], ['Diagnostics', s.diagnostics.length, s.diagnostics[0] ? `Latest ${s.diagnostics[0].pct}%` : 'None yet'],
      ['Last 7 days', week.n ? week.pct + '%' : 'No data', `${week.n} answered`]
    ].forEach(([label, value, note]) => { const c = card(stats); el('div', 'sm-dim', label, c); el('div', 'sm-big', String(value), c); el('div', 'sm-dim', note, c); });

    const charts = el('div', 'sm-two', undefined, body);
    const series = (title, value, shown, note) => { const c = card(charts, title); el('div', 'sm-dim', note, c); s.weeks.forEach(w => meter(c, `Week to ${w.label}`, value(w), shown(w))); };
    series('Accuracy over time', w => w.pct, w => text(w), 'Answered questions');
    series('Practice activity', w => 100 * w.n / Math.max(1, ...s.weeks.map(x => x.n)), w => `${w.n} questions`, 'All selected sources');
    series('Time per question', w => 100 * (w.seconds || 0) / Math.max(1, ...s.weeks.map(x => x.seconds || 0)), w => w.seconds === null ? 'Not recorded' : `${w.seconds}s average`, 'Time is recorded in Practice Center only');
    const levels = card(charts, 'Difficulty');
    ['easy', 'medium', 'hard'].forEach(d => { const r = rate(s.rows.filter(x => x.difficulty === d)); meter(levels, d, r.pct, text(r)); });

    const sections = el('div', 'sm-two', undefined, body);
    [['rw', 'Reading and Writing'], ['math', 'Math']].forEach(([key, title]) => {
      const c = card(sections, title);
      DOMAINS[key].forEach(domain => {
        const rows = s.rows.filter(x => x.domain === domain), r = rate(rows), d = el('details', '', undefined, c), sum = el('summary', 'sm-row', `${domain}: ${text(r)}`, d);
        sum.style.display = 'list-item';
        el('i', '', undefined, el('div', 'sm-bar', undefined, c)).style.width = (r.pct || 0) + '%';
        const skills = [...new Set(rows.map(x => x.skill).filter(Boolean))];
        skills.forEach(k => { const v = rate(rows.filter(x => x.skill === k)); meter(d, k, v.pct, text(v)); });
        if (!skills.length) el('p', 'sm-dim', 'No skill-level data yet.', d);
      });
    });
    const vocab = rate(s.rows.filter(x => x.domain === 'Vocabulary'));
    el('p', 'sm-dim', `Vocabulary questions: ${text(vocab)}. Words mastered: ${SM.words()}.`, body);
    recommend(s);
    compare(s);
  }
  function recommend(s) {
    const c = card(body, 'Skills to practise');
    el('p', 'sm-dim', 'Skills below 70% with at least 5 answers in the current selection.', c);
    const weak = [...new Set(s.rows.filter(x => x.skill).map(x => x.skill))].map(k => [k, rate(s.rows.filter(x => x.skill === k))]).filter(([, r]) => r.n >= 5 && r.pct < 70).sort((a, b) => a[1].pct - b[1].pct).slice(0, 5);
    weak.forEach(([skill, r]) => {
      const row = el('div', 'sm-row', `${skill}: ${text(r)}`, c), actions = el('span', '', undefined, row);
      btn(actions, 'Practise', () => { close(); window.SMPractice.open({ skill }); }, true);
      btn(actions, 'Add to today', async (e) => {
        const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        try { await SM.setDoc(SM.doc(SM.db, 'goals', SM.uid()), { days: { [today]: { tasks: { stats: { title: `Practise ${skill}`, page: 'set', min: 15, done: false } } } } }, { merge: true }); e.target.textContent = 'Added'; e.target.disabled = true; }
        catch (err) { e.target.textContent = 'Not saved'; }
      });
    });
    if (!weak.length) el('p', '', 'No skill meets that rule yet.', c);
  }
  function compare(s) {
    const two = el('div', 'sm-two', undefined, body);
    const change = (n) => n === null ? '' : `, ${n >= 0 ? 'up' : 'down'} ${Math.abs(n)} points`;
    const assessments = (title, list, note) => {
      const c = card(two, title); el('div', 'sm-dim', note, c);
      list.forEach(r => {
        const d = el('details', '', undefined, c);
        el('summary', 'sm-row', `${r.at?.toDate?.().toLocaleDateString() || ''} ${r.title}: ${r.pct}% (${r.right} of ${r.total}, ${r.blank} unanswered)${change(r.change)}`, d).style.display = 'list-item';
        d.ontoggle = () => {
          if (!d.open || d.childElementCount > 1) return;
          r.review.forEach((q, n) => {
            const box = card(d, `Question ${n + 1}: ${isRight(q) ? 'Correct' : q.answer ? 'Incorrect' : 'Unanswered'}`);
            [q.passage, q.prompt, ...(q.choices || []).map((t, i) => `${'ABCD'[i]}. ${t}`), `Your answer: ${q.answer || 'none'}. Correct: ${q.correct}`, q.explanation].filter(Boolean).forEach(t => SM.rich(el('div', '', undefined, box), t));
          });
        };
      });
      if (!list.length) el('p', '', 'Nothing to compare yet.', c);
    };
    assessments('Diagnostics', s.diagnostics, 'Change is against the previous diagnostic of the same type. Questions differ, so treat it as a guide.');
    assessments('Mock exams', s.mocks, 'Change is shown only between attempts at the same test.');
    const p = card(two, 'Recent practice sessions');
    s.sessions.slice(0, 6).forEach(x => meter(p, new Date(Number(x.id.split('_')[1])).toLocaleDateString(), x.pct, text(x)));
    if (!s.sessions.length) el('p', '', 'No practice sessions yet.', p);
    const m = card(two, 'Before and after reviewing mistakes'), effects = reviewEffect(cache.history, cache.mistakes);
    effects.forEach(x => el('div', 'sm-row', `${x.skill}: ${text(x.before)} before, ${text(x.after)} after`, m));
    el('p', 'sm-dim', effects.length ? 'This does not prove reviewing caused the change.' : 'Needs 3 answers on a skill both before and after reviewing it.', m);
  }
  addEventListener('keydown', e => { if (document.getElementById('smStats')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMAnalytics = { open, close, compute, reviewEffect, stale() { cache = null; }, reset() { turn++; close(); cache = null; filters = { source: '', days: 0 }; } };
})();
