// Full Test Builder over the tests collection. Publishing stores a fixed copy in tests/{id}/snapshot and tests/{id}/keys.
(() => {
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const rich = (parent, html) => { const d = el('div', '', undefined, parent); SM.rich(d, html); return d; };
  const plain = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim().slice(0, 60);
  const list = async (...path) => (await SM.getDocs(SM.collection(SM.db, ...path))).docs.map(d => ({ ...d.data(), id: d.id }));
  const one = async (...path) => (await SM.getDoc(SM.doc(SM.db, ...path))).data();
  const DEFAULTS = [['Reading and Writing, Module 1', 32], ['Reading and Writing, Module 2', 32], ['Math, Module 1', 35], ['Math, Module 2', 35]];
  let data = null, test = null, body, status, dirty = false, busy = false, turn = 0;

  function close(force) { if (!force && dirty && !confirm('Leave without saving this test?')) return; dirty = false; document.getElementById('smTests')?.remove(); }
  function frame(heading) {
    if (!document.getElementById('smTests')) {
      const root = el('div', '', undefined, document.body); root.id = 'smTests'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Full test builder');
      const head = el('header', '', undefined, root); el('strong', '', '', head).id = 'tbTitle'; btn(head, 'Close', () => close());
      body = el('main', '', undefined, root);
    }
    document.getElementById('tbTitle').textContent = heading; body.replaceChildren();
    status = el('p', 'sm-dim', '', body); status.setAttribute('role', 'status');
  }
  async function open(message) {
    if (!['superAdmin', 'contentEditor'].includes(SM.role())) return;
    const mine = ++turn; dirty = false; test = null; frame('Full Test Builder'); status.textContent = 'Loading…';
    try {
      const [tests, questions, passages] = await Promise.all([list('tests'), list('questions'), list('passages')]);
      if (mine !== turn || !document.getElementById('smTests')) return;
      data = { tests: tests.filter(t => t.modules), questions, passages };
    } catch (e) { console.warn(e); status.textContent = 'Could not load. Check your connection and the latest rules.'; return; }
    status.textContent = typeof message === 'string' ? message : '';
    btn(el('div', '', undefined, body), 'New test', () => edit(null), true);
    data.tests.forEach(t => {
      const c = card(body, `${t.title} (${t.status})`);
      el('div', 'sm-dim', `${t.modules.length} modules, ${t.questionIds.length} questions${t.status === 'published' && !t.frozen ? '. No fixed copy yet: publish again to make one.' : ''}`, c);
      btn(c, 'Open', () => edit(t), true); btn(c, 'Duplicate', () => edit({ ...t, id: null, title: `${t.title} (copy)`, status: 'draft' }));
    });
    if (!data.tests.length) el('p', 'sm-dim', 'No full tests yet.', body);
  }
  function edit(t) {
    test = { id: t?.id || null, title: t?.title || '', description: t?.description || '', instructions: t?.instructions || '', status: t?.status || 'draft',
      points: t?.points || { easy: 30, medium: 20, hard: 10 },
      modules: t ? t.modules.map(m => ({ ...m, ids: [...m.ids] })) : DEFAULTS.map(([name, minutes]) => ({ name, minutes, ids: [] })) };
    dirty = !!t && !t.id; draw();
  }
  const touched = () => { dirty = true; status.textContent = 'Unsaved changes'; };
  const find = (id) => data.questions.find(q => q.id === id);

  function draw() {
    frame(test.id ? 'Edit test' : 'New test');
    btn(el('div', '', undefined, body), 'Back to tests', () => { if (!dirty || confirm('Leave without saving?')) open(); });
    const info = card(body, 'Test details');
    const field = (parent, label, key, type = 'text', target = test) => {
      const i = el(type === 'area' ? 'textarea' : 'input', '', undefined, el('label', '', label, parent));
      if (type !== 'area') i.type = type; i.value = target[key]; i.oninput = () => { target[key] = type === 'number' ? Number(i.value) : i.value; touched(); }; return i;
    };
    field(info, 'Title', 'title'); field(info, 'Description', 'description', 'area'); field(info, 'Instructions for students', 'instructions', 'area');
    const pts = el('div', 'sm-grid', undefined, info);
    ['easy', 'medium', 'hard'].forEach(k => field(pts, `${k} question points`, k, 'number', test.points));
    test.modules.forEach((m, n) => {
      const c = card(body, `Module ${n + 1}`), grid = el('div', 'sm-grid', undefined, c);
      field(grid, 'Name', 'name', 'text', m); field(grid, 'Minutes', 'minutes', 'number', m);
      m.ids.forEach((id, i) => {
        const q = find(id), row = el('div', 'sm-row', `${i + 1}. ${q ? `${q.code || ''} ${plain(q.prompt)} (${q.status})` : 'Deleted question'}`, c), actions = el('span', '', undefined, row);
        const swap = (j) => { [m.ids[i], m.ids[j]] = [m.ids[j], m.ids[i]]; touched(); draw(); };
        btn(actions, '↑', () => swap(i - 1)).disabled = !i; btn(actions, '↓', () => swap(i + 1)).disabled = i === m.ids.length - 1;
        btn(actions, 'Remove', () => { m.ids.splice(i, 1); touched(); draw(); });
      });
      picker(c, m);
      btn(c, 'Remove module', () => { if (!m.ids.length || confirm('Remove this module and its question list?')) { test.modules.splice(n, 1); touched(); draw(); } });
    });
    btn(el('div', '', undefined, body), 'Add module', () => { test.modules.push({ name: `Module ${test.modules.length + 1}`, minutes: 32, ids: [] }); touched(); draw(); });
    overview();
    const preview = el('div', '', undefined, body); preview.style.display = 'grid'; preview.style.gap = '10px';
    const actions = el('div', '', undefined, body);
    btn(actions, 'Preview test', () => showPreview(preview));
    btn(actions, 'Save draft', () => save('draft'));
    btn(actions, 'Publish test', () => save('published'), true);
    btn(actions, 'Write a new question', () => { if (!dirty || confirm('Save the draft first to keep your changes. Leave anyway?')) { close(true); window.SMContent.question(); } });
    actions.appendChild(status);
  }
  function picker(parent, m) {
    const d = el('details', '', undefined, parent); el('summary', 'sm-row', 'Add questions', d).style.display = 'list-item';
    d.ontoggle = () => {
      if (!d.open || d.childElementCount > 1) return;
      const used = () => new Set(test.modules.flatMap(x => x.ids));
      const group = el('select', '', undefined, el('label', '', 'Add a passage with its questions', d));
      el('option', '', 'Choose a passage', group).value = '';
      data.passages.forEach(p => { el('option', '', p.title, group).value = p.id; });
      group.onchange = () => {
        const taken = used(), ids = data.questions.filter(q => q.passageId === group.value && q.status !== 'archived' && !taken.has(q.id)).map(q => q.id);
        if (!ids.length) { status.textContent = 'No unused questions are linked to that passage.'; return; }
        m.ids.push(...ids); touched(); draw();
      };
      const search = el('input', '', undefined, el('label', '', 'Search the Question Bank', d)), box = el('div', '', undefined, d);
      const show = () => {
        box.replaceChildren();
        const taken = used(), text = search.value.toLowerCase();
        data.questions.filter(q => q.status !== 'archived' && !taken.has(q.id) && `${q.code || ''} ${q.domain} ${q.skill} ${plain(q.prompt)}`.toLowerCase().includes(text)).slice(0, 15)
          .forEach(q => btn(el('div', 'sm-row', `${q.code || ''} ${q.domain}: ${plain(q.prompt)} (${q.status})`, box), 'Add', () => { m.ids.push(q.id); touched(); draw(); }));
        if (!box.childElementCount) el('p', 'sm-dim', 'No matching unused questions.', box);
      };
      search.oninput = show; show();
    };
  }
  function overview() {
    const c = card(body, 'Overview'), all = test.modules.flatMap(m => m.ids).map(find).filter(Boolean);
    const tally = (get) => Object.entries(all.reduce((a, q) => { const k = get(q); a[k] = (a[k] || 0) + 1; return a; }, {})).map(([k, n]) => `${k}: ${n}`).join(', ') || 'none';
    [`Total questions: ${all.length}`, `Total time: ${test.modules.reduce((a, m) => a + (m.minutes || 0), 0)} minutes`,
      `Per module: ${test.modules.map(m => m.ids.length).join(', ')}`, `Sections: ${tally(q => q.section === 'math' ? 'Math' : 'Reading and Writing')}`,
      `Domains: ${tally(q => q.domain)}`, `Difficulty: ${tally(q => q.difficulty || 'medium')}`, `Still unpublished: ${all.filter(q => q.status !== 'published').length}`
    ].forEach(t => el('div', 'sm-row', t, c));
  }
  async function showPreview(box) {
    box.replaceChildren();
    if (test.instructions) el('p', '', test.instructions, card(box, 'Instructions'));
    for (const m of test.modules) {
      el('h3', '', `${m.name}: ${m.minutes} minutes`, box);
      for (const [i, id] of m.ids.entries()) {
        const q = find(id); if (!q) continue;
        const c = card(box, `Question ${i + 1}`); if (q.passage) rich(c, q.passage); rich(c, q.prompt);
        (q.choices || []).forEach((t, k) => { el('b', '', 'ABCD'[k], c); rich(c, t); });
      }
    }
  }
  function problems() {
    const ids = test.modules.flatMap(m => m.ids);
    if (!test.title.trim()) return 'Add a title.';
    if (!ids.length) return 'Add at least one question.';
    if (new Set(ids).size !== ids.length) return 'A question appears twice.';
    if (test.modules.some(m => !m.ids.length || !(m.minutes > 0))) return 'Every module needs questions and a time. Remove empty modules.';
    const waiting = ids.filter(id => find(id)?.status !== 'published').length;
    return waiting ? `${waiting} questions are not published or were deleted.` : '';
  }
  async function save(to) {
    if (busy) return;
    const problem = to === 'published' ? problems() : test.title.trim() ? '' : 'Add a title.';
    if (problem) { status.textContent = problem; return; }
    if (to === 'draft' && test.status === 'published' && !confirm('Saving as draft hides this test from students. Continue?')) return;
    busy = true; status.textContent = 'Saving…';
    try {
      const ref = test.id ? SM.doc(SM.db, 'tests', test.id) : SM.doc(SM.collection(SM.db, 'tests'));
      const id = test.id || ref.id, ids = test.modules.flatMap(m => m.ids);
      const doc = { title: test.title.trim(), description: test.description, instructions: test.instructions, points: test.points, modules: test.modules, questionIds: ids, status: to, frozen: to === 'published', updatedAt: SM.serverTimestamp() };
      if (to === 'published') {
        // The copy is written before the test is shown to students
        for (const [n, qid] of ids.entries()) {
          const q = find(qid), key = await one('answerKeys', qid);
          if (!key?.answer) throw new Error(`Question ${n + 1} has no answer`);
          status.textContent = `Copying ${n + 1} of ${ids.length}…`;
          await SM.setDoc(SM.doc(SM.db, 'tests', id, 'snapshot', qid), { section: q.section, domain: q.domain, skill: q.skill || '', difficulty: q.difficulty || 'medium', type: q.type, passage: q.passage || '', prompt: q.prompt, choices: q.choices || [] });
          await SM.setDoc(SM.doc(SM.db, 'tests', id, 'keys', qid), { answer: key.answer, explanation: key.explanation || '' });
        }
      }
      await SM.setDoc(ref, doc);
      dirty = false; busy = false;
      await open(to === 'published' ? 'Test published with a fixed copy.' : 'Draft saved.');
    } catch (e) { console.warn(e); busy = false; status.textContent = `Not saved. ${e.message?.startsWith('Question') ? e.message : 'Check your connection and the latest rules.'}`; }
  }
  addEventListener('keydown', e => { if (document.getElementById('smTests')) e.stopPropagation(); }, true);
  window.SMTests = { open: () => open(), close, reset() { turn++; close(true); data = test = null; } };
})();
