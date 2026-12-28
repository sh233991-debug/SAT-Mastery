// Mistake Notebook over users/{uid}/mistakes. Resolved is the existing "understood" field.
(() => {
  const REASONS = ['Misunderstood the question', 'Inference error', 'Vocabulary issue', 'Grammar rule', 'Calculation error', 'Conceptual misunderstanding', 'Time management', 'Careless selection'];
  const SOURCES = { practice: 'Practice', test: 'Mock exam', diagnostic: 'Diagnostic', vocab: 'Vocabulary' };
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const rich = (parent, text) => { const d = el('div', '', undefined, parent); SM.rich(d, text); return d; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const list = async (ref) => (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id }));
  const when = (r) => r.at?.toDate?.() || null;
  const assessment = (r) => r.title || SOURCES[r.source] || 'Earlier practice';
  const clean = (v) => String(v).trim().toLowerCase();
  let me = '', student = '', data = null, body, filters = {}, turn = 0;

  const close = () => document.getElementById('smNote')?.remove();
  function frame() {
    if (!document.getElementById('smNote')) {
      const root = el('div', '', undefined, document.body); root.id = 'smNote'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Mistake Notebook');
      const head = el('header', '', undefined, root); el('strong', '', 'Mistake Notebook', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    body.replaceChildren();
  }
  async function students() {
    const role = SM.role();
    if (role === 'superAdmin') return (await list(SM.collection(SM.db, 'profiles'))).filter(p => p.id !== me);
    if (role !== 'tutor') return [];
    const links = await list(SM.query(SM.collection(SM.db, 'links'), SM.where('tutorId', '==', me)));
    return Promise.all(links.map(async l => ({ name: 'Student', ...(await SM.getDoc(SM.doc(SM.db, 'profiles', l.id))).data(), id: l.id })));
  }
  async function open(id) {
    if (!SM.uid()) return;
    me = SM.uid(); student = id || me; const mine = ++turn;
    frame(); el('p', '', 'Loading…', body);
    const own = student === me;
    try {
      const [mistakes, history, people, goal] = await Promise.all([
        list(SM.collection(SM.db, 'users', student, 'mistakes')), list(SM.collection(SM.db, 'users', student, 'history')), students().catch(() => []),
        own ? SM.getDoc(SM.doc(SM.db, 'goals', me)).then(s => s.data() || {}) : {}]);
      if (mine !== turn || SM.uid() !== me) return;
      data = { mistakes, history, people, goal };
    } catch (e) { console.warn(e); if (mine !== turn) return; frame(); el('p', '', 'Could not load. Check your connection and that the latest rules are published.', body); btn(body, 'Try again', () => open(id)); return; }
    filters = {}; draw();
  }

  function draw() {
    frame();
    const own = student === me;
    if (data.people.length) {
      const pick = el('select', '', undefined, el('label', '', 'Whose notebook', body));
      [{ id: me, name: 'My notebook' }, ...data.people].forEach(p => { el('option', '', p.name || p.email, pick).value = p.id; });
      pick.value = student; pick.onchange = () => open(pick.value);
    }
    if (own) {
      const label = el('label', '', undefined, body), box = el('input', '', undefined, label); box.type = 'checkbox'; box.checked = data.goal.autoSave !== false; label.append(' Save wrong answers to this notebook automatically');
      box.onchange = async () => { try { await SM.setDoc(SM.doc(SM.db, 'goals', me), { autoSave: box.checked }, { merge: true }); data.goal.autoSave = box.checked; } catch (e) { box.checked = !box.checked; } };
    }
    analytics();
    const form = card(body, 'Filter'), grid = el('div', 'sm-grid', undefined, form), results = el('div', '', undefined, body);
    results.style.display = 'grid'; results.style.gap = '12px';
    const values = (field) => [...new Set(data.mistakes.map(field).filter(Boolean))].sort().map(v => [v, v]);
    const add = (name, label, options) => {
      const s = el('select', '', undefined, el('label', '', label, grid));
      [['', 'All'], ...options].forEach(([v, t]) => { el('option', '', t, s).value = v; });
      s.value = filters[name] || ''; s.onchange = () => { filters[name] = s.value; fill(); };
    };
    add('section', 'Section', [['rw', 'Reading and Writing'], ['math', 'Math']]); add('domain', 'Domain', values(r => r.domain)); add('skill', 'Skill', values(r => r.skill));
    add('difficulty', 'Difficulty', values(r => r.difficulty)); add('assessment', 'Assessment', values(assessment));
    add('reviewed', 'Review', [['yes', 'Reviewed'], ['no', 'Not reviewed']]); add('resolved', 'Status', [['no', 'Unresolved'], ['yes', 'Resolved']]);
    const since = el('input', '', undefined, el('label', '', 'Missed since', grid)); since.type = 'date'; since.onchange = () => { filters.since = since.value; fill(); };
    const matching = () => data.mistakes.filter(r => ['section', 'domain', 'skill', 'difficulty'].every(k => !filters[k] || r[k] === filters[k])
      && (!filters.assessment || assessment(r) === filters.assessment) && (!filters.reviewed || !!r.reviewedAt === (filters.reviewed === 'yes'))
      && (!filters.resolved || !!r.understood === (filters.resolved === 'yes')) && (!filters.since || (when(r) && when(r) >= new Date(filters.since + 'T00:00'))));
    if (own) btn(form, 'New practice from these skills', (e) => similar(matching().filter(r => !r.understood), e.target), true);
    const count = el('p', 'sm-dim', '', form); count.setAttribute('role', 'status');
    function fill() {
      const rows = matching().sort((a, b) => (when(b) || 0) - (when(a) || 0));
      count.textContent = `${rows.length} of ${data.mistakes.length} mistakes`;
      results.replaceChildren();
      rows.forEach(r => entry(results, r));
      if (!rows.length) el('p', 'sm-dim', data.mistakes.length ? 'No mistakes match these filters.' : 'No mistakes saved yet.', results);
    }
    fill();
  }

  function analytics() {
    const m = data.mistakes, two = el('div', 'sm-two', undefined, body);
    const counts = (rows, field, weight) => Object.entries(rows.reduce((a, r) => { if (r[field]) a[r[field]] = (a[r[field]] || 0) + weight(r); return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const block = (title, rows, empty) => { const c = card(two, title); rows.forEach(t => el('div', 'sm-row', t, c)); if (!rows.length) el('p', 'sm-dim', empty, c); return c; };
    block('Progress', [`Resolved: ${m.filter(r => r.understood).length}`, `Unresolved: ${m.filter(r => !r.understood).length}`, `Awaiting review: ${m.filter(r => !r.reviewedAt && !r.understood).length}`], '');
    block('Most frequent reasons', counts(m, 'reason', () => 1).map(([k, n]) => `${k}: ${n}`), 'No reasons chosen yet.');
    block('Repeatedly missed skills', counts(m, 'skill', r => r.attempts || 1).filter(([, n]) => n > 1).map(([k, n]) => `${k}: missed ${n} times`), 'No skill missed more than once.');
    // Accuracy on a skill before and after its first reviewed mistake
    const changes = [...new Set(m.filter(r => r.reviewedAt && r.skill).map(r => r.skill))].map(skill => {
      const first = Math.min(...m.filter(r => r.skill === skill && r.reviewedAt).map(r => r.reviewedAt)) / 1000;
      const rows = data.history.filter(h => h.skill === skill && h.at?.seconds), a = rows.filter(h => h.at.seconds < first), b = rows.filter(h => h.at.seconds > first);
      const pct = (l) => Math.round(100 * l.filter(h => h.correct).length / l.length);
      return a.length >= 3 && b.length >= 3 ? `${skill}: ${pct(a)}% before, ${pct(b)}% after` : null;
    }).filter(Boolean);
    const c = block('Accuracy after review', changes, 'Needs at least 3 answers on a skill both before and after reviewing it.');
    if (changes.length) el('p', 'sm-dim', 'A change does not prove that reviewing caused it.', c);
  }

  function entry(parent, r) {
    const own = student === me, ref = SM.doc(SM.db, 'users', student, 'mistakes', r.id), box = el('details', 'sm-card', undefined, parent);
    el('summary', '', `${r.domain} · ${r.difficulty || 'medium'} · ${r.understood ? 'Resolved' : r.reviewedAt ? 'Reviewed' : 'Not reviewed'} · ${String(r.prompt).replace(/<[^>]*>/g, ' ').slice(0, 60)}`, box);
    const save = async (data_, status) => { try { await SM.setDoc(ref, data_, { merge: true }); Object.assign(r, data_); status.textContent = 'Saved'; return true; } catch (e) { status.textContent = 'Not saved. Check your connection and permissions.'; return false; } };
    box.ontoggle = () => {
      if (!box.open || box.childElementCount > 1) return;
      el('div', 'sm-dim', `${r.skill || 'No skill set'} · ${assessment(r)} · ${when(r)?.toLocaleDateString() || ''} · Attempts missed: ${r.attempts || 1} · Time: ${r.seconds ? r.seconds + 's' : 'not recorded'}`, box);
      if (r.passage) rich(box, r.passage); rich(box, r.prompt);
      (r.choices || []).forEach((t, n) => { const l = 'ABCD'[n]; rich(box, `${l}. ${t}`); if (l === r.correct) el('b', 'sm-dim', '✓ Correct answer', box); if (l === r.answer) el('b', 'sm-dim', ' ✗ Selected answer', box); });
      el('p', '', `Selected: ${r.answer || 'none'}. Correct: ${r.correct}`, box); rich(box, r.explanation || 'No explanation was added.');
      const status = el('p', 'sm-dim', '', box); status.setAttribute('role', 'status');
      const reason = el('select', '', undefined, el('label', '', `Why was it missed?${r.reasonBy === 'tutor' ? ' (set by tutor)' : ''}`, box));
      [['', 'Not chosen'], ...REASONS.map(x => [x, x])].forEach(([v, t]) => { el('option', '', t, reason).value = v; });
      reason.value = r.reason || ''; reason.onchange = () => save({ reason: reason.value, reasonBy: own ? 'student' : 'tutor' }, status);
      const field = own ? 'note' : 'tutorNote';
      const note = el('textarea', '', undefined, el('label', '', own ? 'My notes' : 'Tutor note the student can see', box)); note.rows = 3; note.maxLength = 2000; note.value = r[field] || '';
      btn(box, 'Save note', () => save({ [field]: note.value }, status));
      if (own && r.tutorNote) el('p', '', `Tutor note: ${r.tutorNote}`, box);
      if (!own) { if (r.note) el('p', '', `Student note: ${r.note}`, box); return; }
      const again = el('div', '', undefined, box);
      btn(again, 'Try the question again', () => {
        again.replaceChildren(); const out = el('p', '', '', again); out.setAttribute('role', 'status');
        const check = (v) => { out.textContent = r.correct.split(',').map(clean).includes(clean(v)) ? 'Correct this time' : 'Not yet'; };
        if (r.choices?.length) r.choices.forEach((t, n) => btn(again, 'ABCD'[n], () => check('ABCD'[n])));
        else { const i = el('input', '', undefined, again); i.setAttribute('aria-label', 'Your answer'); btn(again, 'Check', () => check(i.value)); }
      });
      const actions = el('div', '', undefined, box);
      btn(actions, r.reviewedAt ? 'Reviewed ✓' : 'Mark as reviewed', async (e) => { if (!r.reviewedAt && await save({ reviewedAt: Date.now() }, status)) e.target.textContent = 'Reviewed ✓'; });
      btn(actions, r.understood ? 'Reopen' : 'Mark as resolved', async () => { if (await save(r.understood ? { understood: false } : { understood: true, reviewedAt: r.reviewedAt || Date.now() }, status)) draw(); }, true);
      btn(actions, 'Similar question', (e) => similar([r], e.target, 1));
    };
  }

  // Different published questions on the same skills: never ones already in the notebook, unanswered ones first
  async function similar(rows, button, count = 10) {
    if (!rows.length) { button.textContent = 'No unresolved mistakes to use'; return; }
    try {
      const all = await list(SM.query(SM.collection(SM.db, 'questions'), SM.where('status', '==', 'published')));
      const missed = new Set(data.mistakes.map(r => r.id)), answered = new Set(data.history.map(h => h.qid));
      const skills = new Set(rows.map(r => r.skill).filter(Boolean)), domains = new Set(rows.filter(r => !r.skill).map(r => r.domain));
      const ids = all.filter(q => q.pool !== 'test' && !missed.has(q.id) && (skills.has(q.skill) || domains.has(q.domain)))
        .sort((a, b) => (answered.has(a.id) - answered.has(b.id)) || Math.random() - 0.5).slice(0, count).map(q => q.id);
      if (!ids.length) { button.textContent = 'No new published question on this skill yet'; return; }
      close(); window.SMPractice.open({ ids });
    } catch (e) { button.textContent = 'Could not load questions'; }
  }
  addEventListener('keydown', e => { if (document.getElementById('smNote')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMMistakes = { open, close, reset() { turn++; close(); data = null; me = student = ''; } };
})();
