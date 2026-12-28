// Practice Center: custom sets from published questions. Answers go into the existing history and Mistake Notebook.
(() => {
  const DOMAINS = { rw: ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions'], math: ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry'] };
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const rich = (parent, text) => { const d = el('div', '', undefined, parent); SM.rich(d, text); return d; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const pct = (l) => l.length ? Math.round(100 * l.filter(x => x.correct).length / l.length) : 0;
  const line = (l) => `${pct(l)}% (${l.filter(x => x.correct).length} of ${l.length})`;
  const mins = (s) => `${Math.floor(s / 60)}m ${s % 60}s`;
  let data = null, run = null, timer = null, body, heading, clock, shownAt = 0, owner = '';
  const key = () => `sat_prac_${owner}`;
  const keep = () => { try { localStorage.setItem(key(), JSON.stringify(run)); } catch (e) { /* blocked */ } };
  const saveGoal = (d) => SM.setDoc(SM.doc(SM.db, 'goals', owner), d, { merge: true });

  // Adds the time spent on the question that is on screen
  function bank() { if (run && shownAt) { run.items[run.i].seconds += Math.round((Date.now() - shownAt) / 1000); shownAt = 0; keep(); } }
  function close() { bank(); clearInterval(timer); document.getElementById('smPrac')?.remove(); }
  function frame(title) {
    clearInterval(timer);
    if (!document.getElementById('smPrac')) {
      const root = el('div', '', undefined, document.body); root.id = 'smPrac'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Practice Center');
      const head = el('header', '', undefined, root); heading = el('strong', '', '', head); clock = el('strong', '', '', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    heading.textContent = title; clock.textContent = ''; body.replaceChildren();
  }

  async function load() {
    const list = async (ref) => (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id }));
    const live = (name) => list(SM.query(SM.collection(SM.db, name), SM.where('status', '==', 'published')));
    const mine = (name) => list(SM.collection(SM.db, 'users', owner, name));
    const [questions, sets, history, mistakes, goal] = await Promise.all([live('questions'), live('tests'), mine('history'), mine('mistakes'), SM.getDoc(SM.doc(SM.db, 'goals', owner)).then(s => s.data() || {})]);
    data = { questions, sets: sets.filter(s => !s.modules), history, mistakes, goal };
  }

  async function open(preset = {}) {
    if (!SM.uid()) return;
    bank(); owner = SM.uid(); run = null; frame('Practice Center'); el('p', '', 'Loading…', body);
    try { await load(); } catch (e) { body.replaceChildren(); el('p', '', 'Could not load. Check your connection.', body); btn(body, 'Try again', () => open(preset)); return; }
    if (SM.uid() !== owner || !document.getElementById('smPrac')) return;
    if (preset.ids) { const chosen = data.questions.filter(q => preset.ids.includes(q.id)); if (start(chosen, chosen.length, false, false)) return; }
    setup(preset);
  }

  function setup(preset) {
    frame('Practice Center');
    let saved = null; try { saved = JSON.parse(localStorage.getItem(key())); } catch (e) { /* none */ }
    if (saved) { const c = card(body, 'Unfinished practice set'); btn(c, 'Resume', () => { run = saved; show(); }, true); btn(c, 'Discard', () => { localStorage.removeItem(key()); setup(preset); }); }
    const nav = el('div', '', undefined, body);
    btn(nav, 'My practice history', historyView); btn(nav, 'Saved questions', savedView);
    const form = card(body, 'Make a practice set'), grid = el('div', 'sm-grid', undefined, form), f = {};
    const select = (name, label, options) => { const l = el('label', '', label, grid); f[name] = el('select', '', undefined, l); fill(f[name], options); return f[name]; };
    const fill = (s, options) => { s.replaceChildren(); options.forEach(([v, t]) => { el('option', '', t, s).value = v; }); };
    select('set', 'Practice set', [['', 'Any question'], ...data.sets.map(s => [s.id, s.title])]);
    select('section', 'Section', [['', 'Both sections'], ['rw', 'Reading and Writing'], ['math', 'Math']]);
    select('domain', 'Domain', []); select('skill', 'Skill', []);
    select('difficulty', 'Difficulty', [['', 'All'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]);
    select('type', 'Question type', [['', 'All'], ['mc', 'Multiple choice'], ['spr', 'Typed answer']]);
    f.count = el('input', '', undefined, el('label', '', 'Number of questions', grid)); Object.assign(f.count, { type: 'number', min: 1, max: 100, value: 10 });
    select('timed', 'Timer', [['', 'Untimed'], ['1', 'Timed']]);
    const repeatLabel = el('label', '', undefined, form); f.repeat = el('input', '', undefined, repeatLabel); f.repeat.type = 'checkbox'; repeatLabel.append(' Repeat questions if there are not enough');
    const found = el('p', 'sm-dim', '', form); found.setAttribute('role', 'status');
    const matches = () => {
      const set = data.sets.find(s => s.id === f.set.value);
      return data.questions.filter(q => (set ? set.questionIds.includes(q.id) : q.pool !== 'test')
        && (!f.section.value || q.section === f.section.value) && (!f.domain.value || q.domain === f.domain.value) && (!f.skill.value || q.skill === f.skill.value)
        && (!f.difficulty.value || (q.difficulty || 'medium') === f.difficulty.value) && (!f.type.value || q.type === f.type.value));
    };
    const domains = () => fill(f.domain, [['', 'All domains'], ...(f.section.value ? DOMAINS[f.section.value] : [...DOMAINS.rw, ...DOMAINS.math]).map(d => [d, d])]);
    const skills = () => fill(f.skill, [['', 'All skills'], ...[...new Set(data.questions.filter(q => !f.domain.value || q.domain === f.domain.value).map(q => q.skill).filter(Boolean))].sort().map(s => [s, s])]);
    const count = () => { found.textContent = `${matches().length} questions match.`; };
    domains(); if (preset.domain) f.domain.value = preset.domain; if (preset.set) { f.set.value = preset.set; f.count.value = data.sets.find(s => s.id === preset.set)?.questionIds.length || 10; } skills(); if (preset.skill) f.skill.value = preset.skill; count();
    f.section.onchange = () => { domains(); skills(); count(); }; f.domain.onchange = () => { skills(); count(); };
    [f.set, f.skill, f.difficulty, f.type].forEach(s => { s.onchange = count; });
    btn(form, 'Generate practice set', () => {
      if (!start(matches(), Math.min(100, Math.max(1, Math.floor(f.count.value) || 10)), !!f.timed.value, f.repeat.checked)) found.textContent = 'No questions match. Change a filter.';
    }, true);
    recommend();
  }

  function start(pool, count, timed, repeat) {
    if (!pool.length) return false;
    const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);
    let chosen = shuffle(pool).slice(0, count);
    while (repeat && chosen.length < count) chosen = chosen.concat(shuffle(pool).slice(0, count - chosen.length));
    const limit = chosen.reduce((a, q) => a + (q.section === 'math' ? 95 : 71), 0);
    run = { id: `prac_${Date.now()}`, i: 0, ends: timed ? Date.now() + limit * 1000 : 0, items: chosen.map(q => ({ id: q.id, answer: '', key: null, mark: false, seconds: 0 })) };
    keep(); show(); return true;
  }

  // Suggestions are simple rules over this student's records; they are not adaptive testing
  function recommend() {
    const box = card(body, 'Suggested for you');
    el('p', 'sm-dim', 'Based on your saved answers using fixed rules. This is not adaptive testing.', box);
    const usable = data.questions.filter(q => q.pool !== 'test');
    const add = (label, pool, task) => {
      if (!pool.length) return;
      const row = el('div', 'sm-row', `${label} (${pool.length} available)`, box), actions = el('span', '', undefined, row);
      btn(actions, 'Practise', () => start(pool, 10, false, false), true);
      btn(actions, 'Add to today', async (e) => {
        const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        try { await saveGoal({ days: { [today]: { tasks: { rec: { title: task, page: 'set', min: 15, done: false } } } } }); e.target.textContent = 'Added'; e.target.disabled = true; } catch (err) { e.target.textContent = 'Not saved'; }
      });
    };
    const missed = new Set(data.mistakes.filter(m => !m.understood).map(m => m.skill).filter(Boolean));
    add('Skills from your mistakes', usable.filter(q => missed.has(q.skill)), 'Practise skills you missed');
    const domains = [...new Set(data.history.map(h => h.domain))].map(d => [d, data.history.filter(h => h.domain === d)]).filter(([, l]) => l.length >= 3 && pct(l) < 70).sort((a, b) => pct(a[1]) - pct(b[1]));
    if (domains[0]) add(`Weak domain: ${domains[0][0]}, ${pct(domains[0][1])}%`, usable.filter(q => q.domain === domains[0][0]), `Practise ${domains[0][0]}`);
    const cutoff = Date.now() / 1000 - 14 * 86400, recent = new Set(data.history.filter(h => (h.at?.seconds || 0) > cutoff).map(h => h.skill));
    add('Skills not practised in 14 days', usable.filter(q => q.skill && !recent.has(q.skill)), 'Practise older skills');
    if (box.childElementCount < 3) el('p', 'sm-dim', 'Answer more questions to get suggestions.', box);
  }

  function show() {
    const item = run.items[run.i], q = data.questions.find(x => x.id === item.id);
    if (!q) { run.items.splice(run.i, 1); run.i = 0; return run.items.length ? show() : finish(); }
    if (run.ends && Date.now() >= run.ends) return finish();
    frame('Practice');
    if (run.ends) { const tick = () => { const left = Math.max(0, Math.ceil((run.ends - Date.now()) / 1000)); clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (!left) finish(); }; tick(); timer = setInterval(tick, 1000); }
    shownAt = item.key ? 0 : Date.now();
    const go = (n) => { bank(); run.i = n; keep(); show(); };
    const redraw = () => { bank(); show(); };
    const answered = run.items.filter(x => x.key).length;
    el('div', 'sm-dim', `${answered} of ${run.items.length} answered`, body);
    el('i', '', undefined, el('div', 'sm-bar', undefined, body)).style.width = 100 * answered / run.items.length + '%';
    const nav = el('div', 'dg-nav', undefined, body);
    run.items.forEach((x, n) => { const b = el('button', x.key ? 'done' : '', `${n + 1}${x.mark ? ' ⚑' : ''}${x.key ? (x.correct ? ' ✓' : ' ✗') : ''}`, nav); b.setAttribute('aria-current', n === run.i); b.onclick = () => go(n); });
    const cols = el('div', q.passage ? 'dg-cols two' : 'dg-cols', undefined, body);
    if (q.passage) rich(card(cols), q.passage);
    const side = card(cols); el('h3', '', `Question ${run.i + 1} of ${run.items.length}`, side); rich(side, q.prompt);
    if (q.type === 'mc') q.choices.forEach((text, n) => {
      const letter = 'ABCD'[n], b = el('button', 'dg-choice', undefined, side);
      b.setAttribute('aria-pressed', item.answer === letter); el('b', '', letter, b); rich(b, text);
      if (item.key && (item.key.answer === letter || item.answer === letter)) el('b', '', item.key.answer === letter ? '✓ Correct' : '✗ Yours', b).style.marginLeft = 'auto';
      b.onclick = () => { if (!item.key) { item.answer = letter; redraw(); } };
    });
    else { const i = el('input', '', undefined, side); i.setAttribute('aria-label', 'Your answer'); i.maxLength = 100; i.value = item.answer; i.disabled = !!item.key; i.oninput = () => { item.answer = i.value; keep(); }; }
    const status = el('p', '', '', side); status.setAttribute('role', 'status');
    if (item.key) {
      el('h3', '', item.correct ? 'Correct' : `Incorrect. Correct answer: ${item.key.answer}`, side);
      el('div', 'sm-dim', `${q.domain} · ${q.skill || 'No skill set'} · ${q.difficulty || 'medium'}`, side);
      rich(side, item.key.explanation || 'No explanation was added.');
      if (!item.correct && data.goal.autoSave === false) btn(side, 'Add to Mistake Notebook', async (e) => {
        e.target.disabled = true;
        await SM.record(q, item.answer, item.key, false, 'practice', `${run.id}_${run.i}`, { session: run.id, seconds: item.seconds, force: true });
        e.target.textContent = 'Added';
      });
    } else btn(side, 'Submit answer', async (e) => {
      if (!item.answer.trim()) { status.textContent = 'Choose or type an answer first.'; return; }
      e.target.disabled = true; bank();
      const mine = run;
      try {
        await SM.setDoc(SM.doc(SM.db, 'attempts', owner, 'answers', q.id), { answer: item.answer.slice(0, 100), at: SM.serverTimestamp() });
        const k = (await SM.getDoc(SM.doc(SM.db, 'answerKeys', q.id))).data(), clean = (v) => String(v).trim().toLowerCase();
        if (run !== mine) return;
        item.correct = k.answer.split(',').map(clean).includes(clean(item.answer)); item.key = k; keep();
        SM.record(q, item.answer, k, item.correct, 'practice', `${mine.id}_${mine.items.indexOf(item)}`, { session: mine.id, seconds: item.seconds });
        if (document.getElementById('smPrac')) show();
      } catch (err) { console.warn(err); e.target.disabled = false; status.textContent = 'Could not check the answer. Try again.'; }
    }, true);
    const row = el('div', '', undefined, body);
    btn(row, 'Previous', () => go(run.i - 1)).disabled = !run.i;
    btn(row, 'Next', () => go(run.i + 1)).disabled = run.i === run.items.length - 1;
    btn(row, item.mark ? 'Unmark' : 'Mark for review', () => { item.mark = !item.mark; redraw(); });
    btn(row, data.goal.saved?.[q.id] ? 'Saved ✓ (remove)' : 'Save question', async () => {
      const on = !data.goal.saved?.[q.id];
      try { await saveGoal({ saved: { [q.id]: on } }); (data.goal.saved ||= {})[q.id] = on; redraw(); } catch (err) { status.textContent = 'Not saved.'; }
    });
    btn(row, 'Finish', () => { if (run.items.every(x => x.key) || confirm('Finish now? Unsubmitted questions are not counted.')) finish(); }, true);
  }

  function breakdown(rows) {
    const two = el('div', 'sm-two', undefined, body);
    [['By domain', 'domain'], ['By skill', 'skill']].forEach(([title, field]) => {
      const c = card(two, title);
      [...new Set(rows.map(r => r[field]).filter(Boolean))].forEach(v => { const l = rows.filter(r => r[field] === v); el('div', 'sm-row', `${v}: ${line(l)}`, c); el('i', '', undefined, el('div', 'sm-bar', undefined, c)).style.width = pct(l) + '%'; });
    });
  }
  function finish() {
    bank();
    const done = run.items.filter(x => x.key), rows = done.map(x => { const q = data.questions.find(y => y.id === x.id) || {}; return { correct: x.correct, domain: q.domain, skill: q.skill, seconds: x.seconds }; });
    try { localStorage.removeItem(key()); } catch (e) { /* blocked */ }
    frame('Practice results');
    const c = card(body, `${done.length} answered of ${run.items.length}`);
    el('div', 'sm-big', done.length ? line(rows) : 'No answers submitted', c);
    el('p', '', `Incorrect: ${done.length - rows.filter(r => r.correct).length}. Time on questions: ${mins(rows.reduce((a, r) => a + r.seconds, 0))}.`, c);
    breakdown(rows); run = null; btn(body, 'New practice set', () => open(), true);
  }
  function historyView() {
    frame('Practice history');
    const rows = data.history.filter(h => h.source === 'practice'), c = card(body, 'All practice');
    el('p', '', rows.length ? `${line(rows)}. Incorrect: ${rows.filter(r => !r.correct).length}. Time: ${mins(rows.reduce((a, r) => a + (r.seconds || 0), 0))}.` : 'No practice answers yet.', c);
    const sessions = card(body, 'Sessions');
    [...new Set(rows.map(r => r.session).filter(Boolean))].sort().reverse().forEach(id => {
      const l = rows.filter(r => r.session === id);
      el('div', 'sm-row', `${new Date(Number(id.split('_')[1])).toLocaleString()}: ${line(l)}, ${mins(l.reduce((a, r) => a + (r.seconds || 0), 0))}`, sessions);
    });
    breakdown(rows); btn(body, 'Back', () => open(), true);
  }
  function savedView() {
    frame('Saved questions');
    const list = data.questions.filter(q => data.goal.saved?.[q.id]);
    if (!list.length) el('p', '', 'No saved questions yet.', body);
    list.forEach(q => {
      const c = card(body, `${q.domain} · ${q.difficulty || 'medium'}`);
      if (q.passage) rich(c, q.passage); rich(c, q.prompt); (q.choices || []).forEach((t, n) => rich(c, `${'ABCD'[n]}. ${t}`));
      btn(c, 'Show explanation', async (e) => {
        try { const k = (await SM.getDoc(SM.doc(SM.db, 'answerKeys', q.id))).data(); el('p', '', `Correct answer: ${k.answer}`, c); rich(c, k.explanation); e.target.remove(); }
        catch (err) { e.target.textContent = 'Answer this question first'; }
      });
      btn(c, 'Practise', () => start([q], 1, false, false), true);
      btn(c, 'Remove', async () => { try { await saveGoal({ saved: { [q.id]: false } }); data.goal.saved[q.id] = false; savedView(); } catch (e) { /* stays listed */ } });
    });
    btn(body, 'Back', () => open());
  }
  addEventListener('keydown', e => { if (document.getElementById('smPrac')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMPractice = { open, close, reset() { close(); run = null; data = null; owner = ''; } };
})();
