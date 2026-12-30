// Admin Question Bank: filters, preview, "where used", duplicate, archive and safe delete over the same questions collection.
(() => {
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const rich = (parent, html) => { const d = el('div', '', undefined, parent); SM.rich(d, html); return d; };
  const plain = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  const list = async (name) => (await SM.getDocs(SM.collection(SM.db, name))).docs.map(d => ({ ...d.data(), id: d.id }));
  const one = async (name, id) => (await SM.getDoc(SM.doc(SM.db, name, id))).data();
  const ref = (name, id) => SM.doc(SM.db, name, id);
  const PAGE = 30;
  let data = null, body, status, results, page = 0, filters = {}, busy = false, turn = 0;
  const picked = new Set();

  const close = () => document.getElementById('smBank')?.remove();
  function frame() {
    if (!document.getElementById('smBank')) {
      const root = el('div', '', undefined, document.body); root.id = 'smBank'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Question Bank');
      const head = el('header', '', undefined, root); el('strong', '', 'Question Bank', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    body.replaceChildren();
    status = el('p', 'sm-dim', '', body); status.setAttribute('role', 'status');
  }
  async function open(message) {
    if (!['superAdmin', 'contentEditor'].includes(SM.role())) return;
    const mine = ++turn; frame(); status.textContent = 'Loading…';
    try {
      const [questions, tests, passages] = await Promise.all([list('questions'), list('tests'), list('passages')]);
      // Only a Super Admin can read every assignment
      const assignments = await list('assignments').catch(() => null);
      if (mine !== turn || !document.getElementById('smBank')) return;
      data = { questions, tests, passages, assignments };
    } catch (e) { console.warn(e); status.textContent = 'Could not load. Check your connection and the latest rules.'; btn(body, 'Try again', () => open()); return; }
    picked.clear(); draw(); status.textContent = message || '';
  }
  const testsUsing = (id) => data.tests.filter(t => (t.questionIds || []).includes(id));
  function uses(id) {
    const tests = testsUsing(id), ids = new Set(tests.map(t => t.id));
    const rows = tests.map(t => `${t.modules ? 'Mock exam' : 'Practice set'}: ${t.title} (${t.status})`);
    (data.assignments || []).filter(a => ids.has(a.testId)).forEach(a => rows.push(`Assignment: ${a.title}, ${a.studentName || 'student'} (${a.status})`));
    return rows;
  }

  function draw() {
    frame();
    const top = el('div', '', undefined, body);
    btn(top, 'New question', () => { close(); window.SMContent.question(); }, true); btn(top, 'Passages', () => { close(); window.SMContent.passages(); });
    btn(top, 'Practice sets (older list)', () => { close(); window.adminGo('questions'); });
    const grid = el('div', 'sm-grid', undefined, el('section', 'sm-card', undefined, body));
    const select = (key, label, options) => {
      const s = el('select', '', undefined, el('label', '', label, grid));
      [['', 'All'], ...options].forEach(([v, t]) => { el('option', '', t, s).value = v; });
      s.value = filters[key] || ''; s.onchange = () => { filters[key] = s.value; page = 0; show(); };
    };
    const values = (key) => [...new Set(data.questions.map(q => q[key]).filter(Boolean))].sort().map(v => [v, v]);
    const search = el('input', '', undefined, el('label', '', 'Search ID, text or tag', grid)); search.value = filters.text || '';
    let wait; search.oninput = () => { clearTimeout(wait); wait = setTimeout(() => { filters.text = search.value; page = 0; show(); }, 200); };
    select('section', 'Section', [['rw', 'Reading and Writing'], ['math', 'Math']]); select('domain', 'Domain', values('domain')); select('skill', 'Skill', values('skill'));
    select('difficulty', 'Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]); select('type', 'Type', [['mc', 'Multiple choice'], ['spr', 'Student response']]);
    select('status', 'Status', [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']]); select('passageId', 'Passage', data.passages.map(p => [p.id, p.title]));
    const bulk = el('div', '', undefined, body);
    btn(bulk, 'Select all matching', () => { matching().forEach(q => picked.add(q.id)); show(); });
    btn(bulk, 'Clear selection', () => { picked.clear(); show(); });
    btn(bulk, 'Publish selected', () => change([...picked], 'published'));
    btn(bulk, 'Archive selected', () => change([...picked], 'archived'));
    btn(bulk, 'Delete selected', () => remove([...picked]));
    results = el('div', '', undefined, body); results.style.display = 'grid'; results.style.gap = '10px';
    show();
  }
  function matching() {
    const text = (filters.text || '').trim().toLowerCase();
    return data.questions.filter(q => ['section', 'domain', 'skill', 'difficulty', 'type', 'status', 'passageId'].every(k => !filters[k] || (k === 'difficulty' ? q[k] || 'medium' : q[k]) === filters[k])
      && (!text || `${q.id} ${q.code || ''} ${(q.tags || []).join(' ')} ${q.source || ''} ${plain(q.prompt)} ${plain(q.passage)}`.toLowerCase().includes(text)))
      .sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  }
  function show() {
    const rows = matching(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
    page = Math.min(page, pages - 1); results.replaceChildren();
    el('div', 'sm-dim', `${rows.length} questions, ${picked.size} selected. Page ${page + 1} of ${pages}.`, results);
    rows.slice(page * PAGE, (page + 1) * PAGE).forEach(row);
    if (!rows.length) el('p', 'sm-dim', 'No questions match.', results);
    const nav = el('div', '', undefined, results);
    btn(nav, 'Previous page', () => { page--; show(); }).disabled = !page; btn(nav, 'Next page', () => { page++; show(); }).disabled = page >= pages - 1;
  }
  function row(q) {
    const c = el('section', 'sm-card', undefined, results), label = el('label', '', undefined, c), box = el('input', '', undefined, label);
    box.type = 'checkbox'; box.checked = picked.has(q.id); box.onchange = () => { box.checked ? picked.add(q.id) : picked.delete(q.id); };
    label.append(` ${q.code || q.id}: ${plain(q.prompt).slice(0, 100)}`);
    el('div', 'sm-dim', [q.status, q.domain, q.skill, q.difficulty || 'medium', q.type === 'spr' ? 'Student response' : 'Multiple choice', uses(q.id).length ? `Used in ${uses(q.id).length}` : 'Not used'].filter(Boolean).join(' · '), c);
    const panel = el('div', '', undefined, null);
    btn(c, 'Preview', async () => {
      if (panel.childElementCount) return panel.replaceChildren();
      try {
        const key = await one('answerKeys', q.id) || {};
        if (q.passage) rich(panel, q.passage); rich(panel, q.prompt);
        (q.choices || []).forEach((t, i) => { el('b', '', 'ABCD'[i], panel); rich(panel, t); });
        el('b', '', `Correct answer: ${key.answer || 'not set'}`, panel); rich(panel, key.explanation);
      } catch (e) { el('p', '', 'Could not load the preview.', panel); }
    });
    btn(c, 'Edit', () => { close(); window.SMContent.question(q.id); }, true);
    btn(c, 'Duplicate', () => duplicate(q));
    btn(c, q.status === 'archived' ? 'Restore as draft' : 'Archive', () => change([q.id], q.status === 'archived' ? 'draft' : 'archived'));
    btn(c, 'Where used', () => { panel.replaceChildren(); const found = uses(q.id); (found.length ? found : ['Not in any practice set, mock exam or assignment.']).forEach(t => el('div', 'sm-row', t, panel)); el('p', 'sm-dim', 'Diagnostics pick from published questions when started. Finished attempts keep their own copies.', panel); });
    if (q.passageId) btn(c, 'View passage', () => { panel.replaceChildren(); const p = data.passages.find(x => x.id === q.passageId); el('b', '', p?.title || 'Passage not found', panel); if (p) rich(panel, (p.html || '') + (p.media || '')); });
    btn(c, 'Delete', () => remove([q.id]));
    c.appendChild(panel);
  }

  async function run(work) {
    if (busy) return;
    busy = true; status.textContent = 'Working…';
    let message;
    try { message = await work(); } catch (e) { console.warn(e); message = 'Stopped before finishing. Check your connection and permissions.'; }
    busy = false; SM.reloadBank(); await open(message);
  }
  async function change(ids, to) {
    if (!ids.length) { status.textContent = 'Select some questions first.'; return; }
    // Taking a question out of "published" removes it from any published test that lists it
    const hit = to === 'published' ? [] : ids.filter(id => testsUsing(id).some(t => t.status === 'published'));
    if (hit.length && !confirm(`${hit.length} of these are in a published test. That test will lose them for new attempts. Continue?`)) return;
    if (ids.length > 1 && !hit.length && !confirm(`Change ${ids.length} questions to ${to}?`)) return;
    await run(async () => {
      let done = 0;
      for (const id of ids) {
        const q = data.questions.find(x => x.id === id);
        if (to === 'published') {
          const key = await one('answerKeys', id);
          if (!q.domain || !key?.answer || (q.type !== 'spr' && !(q.choices?.length === 4 && q.choices.every(Boolean)))) continue;
        }
        await SM.setDoc(ref('questions', id), { status: to, updatedBy: SM.uid(), updatedAt: SM.serverTimestamp() }, { merge: true });
        done++;
      }
      return `${done} changed${done < ids.length ? `, ${ids.length - done} skipped as incomplete` : ''}.`;
    });
  }
  async function remove(ids) {
    if (!ids.length) { status.textContent = 'Select some questions first.'; return; }
    if (SM.role() !== 'superAdmin') { status.textContent = 'Only a Super Admin can delete. Archive instead.'; return; }
    const safe = ids.filter(id => data.questions.find(q => q.id === id)?.status !== 'published' && !testsUsing(id).length);
    if (!safe.length) { status.textContent = 'Nothing can be deleted: published questions and questions used in a test are protected.'; return; }
    if (!confirm(`Permanently delete ${safe.length} questions? ${ids.length - safe.length} protected ones will be kept.`)) return;
    await run(async () => {
      for (const id of safe) {
        const batch = SM.writeBatch(SM.db);
        batch.delete(ref('questions', id)); batch.delete(ref('answerKeys', id)); batch.delete(ref('questionNotes', id));
        await batch.commit();
      }
      return `${safe.length} deleted, ${ids.length - safe.length} kept.`;
    });
  }
  async function duplicate(q) {
    await run(async () => {
      const key = await one('answerKeys', q.id) || {}, notes = await one('questionNotes', q.id).catch(() => null);
      const target = SM.doc(SM.collection(SM.db, 'questions')), batch = SM.writeBatch(SM.db), { id, ...copy } = q;
      batch.set(target, { ...copy, code: `${q.code || 'Question'} (copy)`, status: 'draft', updatedBy: SM.uid(), updatedAt: SM.serverTimestamp() });
      batch.set(ref('answerKeys', target.id), key);
      if (notes) batch.set(ref('questionNotes', target.id), notes);
      await batch.commit();
      return 'Draft copy created.';
    });
  }
  addEventListener('keydown', e => { if (document.getElementById('smBank')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMBank = { open: () => open(), close, reset() { turn++; close(); data = null; filters = {}; picked.clear(); } };
})();
