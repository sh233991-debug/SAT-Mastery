// Passage Manager and Question Creator. Each question keeps its own copy of a linked passage, so student screens need no change.
(() => {
  const DOMAINS = { rw: ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions'], math: ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry'] };
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const rich = (parent, html) => { const d = el('div', '', undefined, parent); SM.rich(d, html); return d; };
  const clean = (html) => DOMPurify.sanitize(String(html || ''), { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'] });
  const short = (html) => String(html || '').replace(/<[^>]*>/g, ' ').trim().slice(0, 60);
  const list = async (ref) => (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id }));
  const one = async (name, id) => (await SM.getDoc(SM.doc(SM.db, name, id))).data();
  const newRef = (name) => SM.doc(SM.collection(SM.db, name));
  let body, title, status, dirty = false, draftKey = '', last = null, collect = null;

  function close(force) {
    if (!force && dirty && !confirm('You have unsaved changes. Close anyway?')) return;
    dirty = false; collect = null; document.getElementById('smContent')?.remove();
  }
  function frame(heading) {
    if (!document.getElementById('smContent')) {
      const root = el('div', '', undefined, document.body); root.id = 'smContent'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Content editor');
      const head = el('header', '', undefined, root); title = el('strong', '', '', head); btn(head, 'Close', () => close());
      body = el('main', '', undefined, root);
    }
    dirty = false; collect = null; title.textContent = heading; body.replaceChildren();
    status = el('p', 'sm-dim', '', body); status.setAttribute('role', 'status');
  }
  const touched = () => { dirty = true; status.textContent = 'Unsaved changes'; };
  const allowed = () => ['superAdmin', 'contentEditor'].includes(SM.role());

  // One toolbar works on whichever box was used last
  function toolbar(parent) {
    const bar = el('div', 'ct-tools', undefined, parent);
    const insert = (html) => { if (!last?.isConnected) { status.textContent = 'Click inside a text box first.'; return; } last.focus(); document.execCommand('insertHTML', false, html); touched(); };
    const command = (label, name) => { btn(bar, label, () => { last?.focus(); document.execCommand(name); touched(); }).onmousedown = (e) => e.preventDefault(); };
    command('Bold', 'bold'); command('Italic', 'italic'); command('x₂', 'subscript'); command('x²', 'superscript');
    [['Fraction', '\\(\\frac{a}{b}\\)'], ['Equation', '\\(x^2+1=0\\)'], ['√', '\\(\\sqrt{x}\\)'], ['π', 'π'], ['≤', '≤'], ['≥', '≥'], ['°', '°']].forEach(([label, text]) => { btn(bar, label, () => insert(text)).onmousedown = (e) => e.preventDefault(); });
    btn(bar, 'Table', () => {
      const [r, c] = String(prompt('Rows x columns', '3x2') || '').split(/x/i).map(n => Math.min(12, Math.floor(Number(n))));
      if (r > 0 && c > 0) insert(`<table><tbody>${`<tr>${'<td>&nbsp;</td>'.repeat(c)}</tr>`.repeat(r)}</tbody></table><p><br></p>`);
    }).onmousedown = (e) => e.preventDefault();
    btn(bar, 'Graph', () => window.SMMedia?.graph(insert, bar)).onmousedown = (e) => e.preventDefault();
    const file = el('input', '', undefined, el('label', '', 'Add image or graph', bar)); file.type = 'file'; file.accept = 'image/*';
    file.onchange = async () => {
      try {
        const img = await createImageBitmap(file.files[0]), scale = Math.min(1, 900 / img.width), canvas = document.createElement('canvas');
        canvas.width = img.width * scale; canvas.height = img.height * scale;
        const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height);
        const src = canvas.toDataURL('image/jpeg', 0.85);
        if (src.length > 350000) { status.textContent = 'That image is too detailed. Crop it and try again.'; return; }
        const safe = (t) => String(t || '').replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
        const alt = safe(prompt('Describe the image for students who cannot see it', '')), caption = safe(prompt('Caption (optional)', '')), width = Math.min(100, Math.max(10, Number(prompt('Width in percent', '80')) || 80));
        insert(`<figure><img src="${src}" alt="${alt}" width="${width}%">${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure><p><br></p>`);
      } catch (e) { status.textContent = 'Could not read that image.'; }
      file.value = '';
    };
  }
  // Visual box with an HTML source view
  function editor(parent, label, value) {
    const wrap = el('div', '', undefined, parent); el('b', '', label, wrap);
    const area = el('div', 'ct-area', undefined, wrap), source = el('textarea', '', undefined, wrap);
    area.contentEditable = 'true'; area.setAttribute('role', 'textbox'); area.setAttribute('aria-label', label); source.hidden = true; source.setAttribute('aria-label', label + ' HTML');
    area.innerHTML = clean(/<[a-z]/i.test(value || '') ? value : String(value || '').replace(/\n/g, '<br>'));
    area.onfocus = () => { last = area; }; area.oninput = source.oninput = touched;
    const toggle = btn(wrap, 'Edit HTML', () => {
      const show = source.hidden; if (show) source.value = area.innerHTML; else area.innerHTML = clean(source.value);
      source.hidden = !show; area.hidden = show; toggle.textContent = show ? 'Visual editor' : 'Edit HTML';
    });
    return {
      get value() { const html = clean(source.hidden ? area.innerHTML : source.value).trim(); return /<(img|table)|\S/.test(html.replace(/<(?!img|table)[^>]*>|&nbsp;/g, '')) ? html : ''; },
      set value(v) { area.innerHTML = clean(v); source.value = v; }
    };
  }
  const field = (parent, label, value = '') => { const i = el('input', '', undefined, el('label', '', label, parent)); i.value = value; i.oninput = touched; return i; };
  const choose = (parent, label, pairs, value) => { const s = el('select', '', undefined, el('label', '', label, parent)); pairs.forEach(([v, t]) => { el('option', '', t, s).value = v; }); s.value = value ?? pairs[0][0]; s.onchange = touched; return s; };
  const statuses = [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']];
  // A copy of unsaved work stays on this device until it is saved
  setInterval(() => { if (dirty && collect && document.getElementById('smContent')) { try { localStorage.setItem(draftKey, JSON.stringify(collect())); } catch (e) { /* storage full */ } } }, 4000);
  const draft = () => { try { return JSON.parse(localStorage.getItem(draftKey)); } catch (e) { return null; } };
  const saved = () => { dirty = false; status.textContent = 'Saved'; try { localStorage.removeItem(draftKey); } catch (e) { /* blocked */ } SM.reloadBank(); };
  const fail = (e) => { console.warn(e); status.textContent = 'Not saved. Check your connection and that the latest rules are published.'; };
  const size = (...values) => new Blob([JSON.stringify(values)]).size;

  async function passages() {
    if (!allowed()) return;
    frame('Passage Manager'); status.textContent = 'Loading…';
    let all, questions;
    try { [all, questions] = await Promise.all([list(SM.collection(SM.db, 'passages')), list(SM.collection(SM.db, 'questions'))]); } catch (e) { return fail(e); }
    status.textContent = '';
    btn(el('div', '', undefined, body), 'New passage', () => passage(null, questions), true);
    const search = field(body, 'Search passages'), box = el('div', '', undefined, body);
    const draw = () => {
      box.replaceChildren();
      all.filter(p => `${p.title} ${short(p.html)}`.toLowerCase().includes(search.value.toLowerCase())).forEach(p => {
        const c = card(box, `${p.title} (${p.status})`); el('div', 'sm-dim', `${questions.filter(q => q.passageId === p.id).length} linked questions. ${short(p.html)}`, c);
        btn(c, 'Open', () => passage(p, questions));
      });
      if (!all.length) el('p', 'sm-dim', 'No passages yet.', box);
    };
    search.oninput = draw; draw();
  }
  function passage(p, questions) {
    frame(p ? 'Edit passage' : 'New passage'); draftKey = `sat_draft_passage_${p?.id || 'new'}`;
    let id = p?.id;
    btn(el('div', '', undefined, body), 'Back to passages', () => { if (!dirty || confirm('Leave without saving?')) passages(); });
    const form = card(body), name = field(form, 'Passage title', p?.title), state = choose(form, 'Status', statuses, p?.status);
    toolbar(form);
    const text = editor(form, 'Passage text', p?.html), media = editor(form, 'Media area (graphs, maps, diagrams; optional)', p?.media);
    collect = () => ({ title: name.value, status: state.value, html: text.value, media: media.value });
    const old = draft();
    if (old) btn(form, 'Restore unsaved work from this device', (e) => { name.value = old.title; state.value = old.status; text.value = old.html; media.value = old.media; touched(); e.target.remove(); });
    const preview = card(body, 'Student preview'), linked = card(body, 'Linked questions');
    const draw = () => {
      preview.replaceChildren(); el('h3', '', 'Student preview', preview); rich(preview, text.value + media.value);
      questions.filter(q => q.passageId === id && id).forEach((q, n) => { el('h3', '', `Question ${n + 1} (${q.status})`, preview); rich(preview, q.prompt); (q.choices || []).forEach((t, i) => rich(el('div', 'dg-choice', 'ABCD'[i], preview), t)); });
    };
    btn(form, 'Refresh preview', draw);
    btn(form, 'Save passage', async (e) => {
      if (!name.value.trim() || !text.value) { status.textContent = 'Add a title and passage text.'; return; }
      if (size(collect()) > 900000) { status.textContent = 'Too large to save. Use fewer or smaller images.'; return; }
      e.target.disabled = true;
      try {
        const ref = id ? SM.doc(SM.db, 'passages', id) : newRef('passages');
        await SM.setDoc(ref, { ...collect(), title: name.value.trim(), updatedBy: SM.uid(), updatedAt: SM.serverTimestamp() });
        id = ref.id || id; saved();
        const uses = questions.filter(q => q.passageId === id);
        if (uses.length && confirm(`Also update the copy in ${uses.length} linked questions? Finished attempts keep their old copy.`)) {
          for (const q of uses) await SM.setDoc(SM.doc(SM.db, 'questions', q.id), { passage: text.value + media.value, updatedBy: SM.uid(), updatedAt: SM.serverTimestamp() }, { merge: true });
          status.textContent = 'Passage and linked questions saved';
        }
        drawLinks(); draw();
      } catch (err) { fail(err); }
      e.target.disabled = false;
    }, true);
    function drawLinks() {
      linked.replaceChildren(); el('h3', '', 'Linked questions', linked);
      if (!id) return el('p', 'sm-dim', 'Save the passage first, then add questions to it.', linked);
      questions.filter(q => q.passageId === id).forEach(q => btn(el('div', 'sm-row', `${q.code || short(q.prompt)} (${q.status})`, linked), 'Edit', () => { if (!dirty || confirm('Leave without saving?')) question(q.id); }));
      btn(linked, 'Add a question to this passage', () => { if (!dirty || confirm('Leave without saving?')) question(null, id); }, true);
    }
    drawLinks(); draw();
  }

  async function question(id, passageId) {
    if (!allowed()) return;
    frame(id ? 'Edit question' : 'Question Creator'); status.textContent = 'Loading…';
    let q = {}, key = {}, notes = '', all = [], questions = [];
    try {
      [all, questions] = await Promise.all([list(SM.collection(SM.db, 'passages')), list(SM.collection(SM.db, 'questions'))]);
      if (id) { q = await one('questions', id) || {}; key = await one('answerKeys', id) || {}; notes = (await one('questionNotes', id).catch(() => null))?.text || ''; }
    } catch (e) { return fail(e); }
    status.textContent = ''; draftKey = `sat_draft_question_${id || 'new'}`;
    const open = choose(body, 'Open an existing question', [['', 'New question'], ...questions.map(x => [x.id, `${x.code || ''} ${short(x.prompt)} (${x.status})`])], id || '');
    open.onchange = () => { if (!dirty || confirm('Leave without saving?')) question(open.value || null); else open.value = id || ''; };
    const form = el('div', '', undefined, body), info = card(form, 'Basic information'), grid = el('div', 'sm-grid', undefined, info);
    const code = field(grid, 'Title or ID', q.code), section = choose(grid, 'Section', [['rw', 'Reading and Writing'], ['math', 'Math']], q.section), domain = choose(grid, 'Domain', [['', 'Choose']]);
    const domains = (value) => { domain.replaceChildren(); DOMAINS[section.value].forEach(d => { el('option', '', d, domain).value = d; }); domain.value = value || DOMAINS[section.value][0]; };
    domains(q.domain); section.onchange = () => { domains(); touched(); };
    const skill = field(grid, 'Skill', q.skill), level = choose(grid, 'Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], q.difficulty || 'medium'), type = choose(grid, 'Question type', [['mc', 'Multiple choice'], ['spr', 'Student-produced response']], q.type);
    const state = choose(grid, 'Status', statuses, q.status), pool = choose(grid, 'Used in', [['practice', 'Practice and tests'], ['test', 'Full tests only']], q.pool);
    const origin = field(grid, 'Source or reference', q.source), tags = field(grid, 'Tags, separated by commas', (q.tags || []).join(', '));
    const content = card(form, 'Question content'); toolbar(content);
    const link = choose(content, 'Linked passage', [['', 'None, write it here'], ...all.map(p => [p.id, p.title])], passageId || q.passageId || '');
    const own = editor(content, 'Passage for this question only (optional)', q.passageId ? '' : q.passage), prompt_ = editor(content, 'Question prompt', q.prompt);
    const choiceBox = el('div', '', undefined, content), choices = [...'ABCD'].map((l, i) => editor(choiceBox, 'Choice ' + l, q.choices?.[i]));
    const correct = choose(choiceBox, 'Correct answer', [['', 'Not chosen'], ...[...'ABCD'].map(l => [l, l])], q.type === 'spr' ? '' : key.answer || '');
    const typed = field(content, 'Accepted answers, separated by commas', q.type === 'spr' ? key.answer : '');
    const kind = () => { choiceBox.hidden = type.value !== 'mc'; typed.parentElement.hidden = type.value === 'mc'; };
    type.onchange = () => { kind(); touched(); }; kind();
    // If the older editor changed the explanation, show that text and drop the outdated parts
    const parts = key.parts && key.explanation === compose(key.parts) ? key.parts : { correct: key.explanation || '' };
    const why = card(form, 'Explanations'); toolbar(why);
    const right = editor(why, 'Why the correct answer is right', parts.correct), wrong = editor(why, 'Why the other choices are wrong', parts.wrong), rule = editor(why, 'Concept or rule', parts.concept);
    const secret = editor(why, 'Tutor notes (students never see these)', notes);
    collect = () => ({ code: code.value, section: section.value, domain: domain.value, skill: skill.value, difficulty: level.value, type: type.value, status: state.value, pool: pool.value, source: origin.value, tags: tags.value, link: link.value,
      own: own.value, prompt: prompt_.value, choices: choices.map(c => c.value), answer: type.value === 'mc' ? correct.value : typed.value.trim(), parts: { correct: right.value, wrong: wrong.value, concept: rule.value }, notes: secret.value });
    const old = draft();
    if (old) btn(body, 'Restore unsaved work from this device', (e) => {
      section.value = old.section; domains(old.domain); type.value = old.type; kind();
      [[code, 'code'], [skill, 'skill'], [level, 'difficulty'], [state, 'status'], [pool, 'pool'], [origin, 'source'], [tags, 'tags'], [link, 'link'], [own, 'own'], [prompt_, 'prompt'], [secret, 'notes']].forEach(([box, k]) => { box.value = old[k]; });
      choices.forEach((c, i) => { c.value = old.choices[i]; }); (old.type === 'mc' ? correct : typed).value = old.answer;
      right.value = old.parts.correct; wrong.value = old.parts.wrong; rule.value = old.parts.concept; touched(); e.target.remove();
    });
    const preview = el('div', '', undefined, body); preview.hidden = true;
    const actions = el('div', '', undefined, body);
    const passageHtml = (v) => { const p = all.find(x => x.id === v.link); return p ? (p.html || '') + (p.media || '') : v.own; };
    const swap = btn(actions, 'Preview as student', () => {
      const v = collect(), showing = preview.hidden; preview.hidden = !showing; form.hidden = showing; swap.textContent = showing ? 'Back to editing' : 'Preview as student';
      if (!showing) return;
      preview.replaceChildren(); const html = passageHtml(v), cols = el('div', html ? 'dg-cols two' : 'dg-cols', undefined, preview);
      if (html) rich(card(cols), html);
      const side = card(cols); rich(side, v.prompt);
      if (v.type === 'mc') v.choices.forEach((t, i) => { const b = el('button', 'dg-choice', undefined, side); el('b', '', 'ABCD'[i], b); rich(b, t); b.onclick = () => side.querySelectorAll('.dg-choice').forEach(x => x.setAttribute('aria-pressed', x === b)); });
      else el('p', 'sm-dim', 'Students type their answer here.', side);
      el('h3', '', `Correct answer: ${v.answer || 'not chosen'}`, side); rich(side, compose(v.parts));
    });
    btn(actions, 'Save question', async (e) => {
      const v = collect(), explanation = compose(v.parts);
      if (!v.prompt) { status.textContent = 'Write the question prompt.'; return; }
      if (v.status === 'published' && (!v.answer || (v.type === 'mc' && v.choices.some(c => !c)))) { status.textContent = 'To publish, fill all choices and set the correct answer.'; return; }
      const data = { code: v.code.trim(), section: v.section, domain: v.domain, skill: v.skill.trim(), difficulty: v.difficulty, type: v.type, status: v.status, pool: v.pool, source: v.source.trim(),
        tags: v.tags.split(',').map(t => t.trim()).filter(Boolean), passageId: v.link, passage: passageHtml(v), prompt: v.prompt, choices: v.type === 'mc' ? v.choices : [], updatedBy: SM.uid(), updatedAt: SM.serverTimestamp() };
      if (size(data, v.parts, v.notes) > 900000) { status.textContent = 'Too large to save. Use fewer or smaller images.'; return; }
      e.target.disabled = true;
      try {
        const ref = id ? SM.doc(SM.db, 'questions', id) : newRef('questions'), batch = SM.writeBatch(SM.db), qid = id || ref.id;
        batch.set(ref, data, { merge: true });
        batch.set(SM.doc(SM.db, 'answerKeys', qid), { answer: v.answer, explanation, parts: v.parts }, { merge: true });
        batch.set(SM.doc(SM.db, 'questionNotes', qid), { text: v.notes });
        await batch.commit();
        saved(); id = qid; draftKey = `sat_draft_question_${id}`;
      } catch (err) { fail(err); }
      e.target.disabled = false;
    }, true);
    btn(actions, 'New question', () => { if (!dirty || confirm('Leave without saving?')) question(null, link.value); });
  }
  function compose(parts) {
    return [parts.correct || '', parts.wrong ? `<p><b>Why the other choices are wrong</b></p>${parts.wrong}` : '', parts.concept ? `<p><b>Concept</b></p>${parts.concept}` : ''].join('');
  }
  addEventListener('keydown', e => { if (document.getElementById('smContent')) e.stopPropagation(); }, true);
  addEventListener('beforeunload', e => { if (dirty && document.getElementById('smContent')) e.preventDefault(); });
  window.SMContent = { question, passages, close, reset() { close(true); } };
})();
