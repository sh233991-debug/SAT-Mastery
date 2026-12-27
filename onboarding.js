// First-time setup and "Edit profile". Saves into the existing goals/{uid} document (merge only).
(() => {
  const AREAS = ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions', 'Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry', 'Vocabulary'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const close = () => document.getElementById('smOnboard')?.remove();
  function open(goal, save) {
    close();
    const wrap = el('div'); wrap.id = 'smOnboard'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Set up your study profile');
    const box = el('div', 'sm-card'); wrap.appendChild(box); document.body.appendChild(wrap);
    const steps = [], inputs = {};
    const field = (page, key, label, type, attrs = {}) => {
      const l = el('label', '', label), i = el('input'); i.type = type; Object.assign(i, attrs); i.value = goal[key] ?? ''; l.appendChild(i); page.appendChild(l); inputs[key] = i;
    };
    const checks = (page, label, items, chosen) => {
      page.appendChild(el('label', '', label));
      return items.map(([value, text]) => { const l = el('label', 'sm-check'), c = el('input'); c.type = 'checkbox'; c.value = value; c.checked = chosen.includes(value); l.append(c, text); page.appendChild(l); return c; });
    };
    const a = el('div'), b = el('div'), c = el('div');
    a.appendChild(el('h3', '', 'About you'));
    field(a, 'name', 'Your name', 'text', { maxLength: 80 }); field(a, 'grade', 'Current grade', 'text', { maxLength: 20 });
    b.appendChild(el('h3', '', 'Your SAT goal'));
    field(b, 'target', 'Target score (400 to 1600)', 'number', { min: 400, max: 1600, step: 10 });
    field(b, 'testDate', 'Planned test date', 'date');
    field(b, 'current', 'Current estimated score, if you know it', 'number', { min: 400, max: 1600, step: 10 });
    c.appendChild(el('h3', '', 'How you study'));
    const days = checks(c, 'Study days', DAYS.map((d, i) => [i, d]), goal.studyDays || [0, 1, 2, 3, 4]);
    field(c, 'minutes', 'Minutes per study day', 'number', { min: 10, max: 240 });
    const focus = checks(c, 'Areas to improve', AREAS.map(x => [x, x]), goal.focus || []);
    steps.push(a, b, c);
    let at = 0;
    const error = el('p', 'sm-dim'); error.setAttribute('role', 'alert');
    const nav = el('div'), back = el('button', 'sm-btn', 'Back'), next = el('button', 'sm-btn sm-main'), skip = el('button', 'sm-btn', 'Skip setup');
    nav.append(back, next, skip);
    const draw = () => { box.replaceChildren(el('p', 'sm-dim', `Step ${at + 1} of 3. Every question is optional.`), steps[at], error, nav); back.hidden = !at; next.textContent = at === 2 ? 'Save' : 'Next'; error.textContent = ''; steps[at].querySelector('input')?.focus(); };
    const finish = async (data) => {
      next.disabled = skip.disabled = true;
      try { await save(data); close(); } catch (err) { console.warn(err); error.textContent = 'Not saved. Check your connection and try again.'; next.disabled = skip.disabled = false; }
    };
    back.onclick = () => { at--; draw(); };
    next.onclick = () => {
      const bad = [...steps[at].querySelectorAll('input')].find(i => !i.checkValidity());
      if (bad) { error.textContent = 'Please check the highlighted number. Scores go up in steps of 10.'; return bad.focus(); }
      if (at < 2) { at++; return draw(); }
      const num = (k) => Number(inputs[k].value) || 0;
      finish({ onboarded: true, name: inputs.name.value.trim(), grade: inputs.grade.value.trim(), target: num('target'), current: num('current'), testDate: inputs.testDate.value, minutes: num('minutes'), studyDays: days.filter(x => x.checked).map(x => Number(x.value)), focus: focus.filter(x => x.checked).map(x => x.value) });
    };
    skip.onclick = () => finish({ onboarded: true });
    draw();
  }
  window.SMOnboarding = { open, close };
})();
