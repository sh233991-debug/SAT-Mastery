// Study Planner over goals/{uid}. A day is saved once it arrives or is changed; later days are live previews.
(() => {
  const DOMAINS = { rw: ['Information and Ideas', 'Craft and Structure', 'Expression of Ideas', 'Standard English Conventions'], math: ['Algebra', 'Advanced Math', 'Problem-Solving and Data Analysis', 'Geometry and Trigonometry'] };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // Local calendar dates, so a day never shifts with time zones or clock changes
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const live = (tasks) => Object.entries(tasks || {}).filter(([, t]) => !t.moved);

  function generate({ goal = {}, history = [], mistakes = [], work = [], date }) {
    if (goal.testDate && date >= goal.testDate) return {};
    if (!(goal.studyDays || [0, 1, 2, 3, 4, 5, 6]).includes(parse(date).getDay())) return {};
    const total = goal.minutes || 30, priority = [...(goal.rwPriority || []), ...(goal.mathPriority || []), ...(goal.focus || [])];
    const open = mistakes.filter(m => !m.understood), skills = new Map();
    history.filter(h => h.domain !== 'Vocabulary' && !h.blank).forEach(h => {
      const k = `${h.domain}|${h.skill || ''}`, s = skills.get(k) || { domain: h.domain, skill: h.skill || '', n: 0, right: 0 };
      s.n++; s.right += h.correct ? 1 : 0; skills.set(k, s);
    });
    priority.forEach(d => { if (d !== 'Vocabulary' && ![...skills.values()].some(s => s.domain === d)) skills.set(`${d}|`, { domain: d, skill: '', n: 0, right: 0 }); });
    // Lower score means more need: accuracy, lowered for priorities and unresolved mistakes
    const score = (s) => (s.n ? s.right / s.n : 0.5) - (priority.includes(s.domain) ? 0.2 : 0) - Math.min(0.3, 0.1 * open.filter(m => m.skill && m.skill === s.skill).length);
    const ranked = [...skills.values()].sort((a, b) => score(a) - score(b)).slice(0, 4);
    const turn = Math.round(parse(date) / 86400000);
    const practice = (s) => s ? { title: `Practise ${s.skill || s.domain}`, domain: s.domain, skill: s.skill, activity: 'Practice set', page: 'set' } : { title: 'Practise mixed questions', activity: 'Practice set', page: 'set' };
    const parts = [['practice', 5, practice(ranked[turn % (ranked.length || 1)])], ['vocab', 2, { title: 'Review vocabulary words', activity: 'Flashcards', page: 'flashcards' }]];
    if (open.length) parts.push(['mistakes', 2, { title: 'Review saved mistakes', activity: 'Mistake Notebook', page: 'mistakes' }]);
    if (total >= 60 && ranked.length > 1) parts.push(['practice2', 3, practice(ranked[(turn + 1) % ranked.length])]);
    const due = work.filter(a => a.status !== 'submitted' && (!a.due || a.due <= add(date, 7))).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')))[0];
    if (due) parts.push(['assignment', 3, { title: `Assignment: ${due.title}`, activity: 'Assignment', page: 'classroom' }]);
    if (total >= 45 && parse(date).getDay() === (goal.studyDays || [6]).at(-1)) parts.push(['test', 3, { title: 'Weekly timed test', activity: 'Mock exam', page: 'tests' }]);
    const weight = parts.reduce((a, p) => a + p[1], 0);
    return Object.fromEntries(parts.map(([id, w, t]) => [id, { ...t, min: Math.max(5, Math.floor(total * w / weight / 5) * 5), done: false }]));
  }

  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  let data = null, body, week = 0, turn = 0, message = '';
  const close = () => document.getElementById('smPlan')?.remove();
  function frame() {
    if (!document.getElementById('smPlan')) {
      const root = el('div', '', undefined, document.body); root.id = 'smPlan'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Study planner');
      const head = el('header', '', undefined, root); el('strong', '', 'Study Planner', head); btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    body.replaceChildren();
  }
  function go(task) {
    close();
    if (task.page === 'set' && (task.skill || task.domain)) return window.SMPractice.open(task.skill ? { domain: task.domain, skill: task.skill } : { domain: task.domain });
    window.goTo(task.page || 'home');
  }
  const save = async (patch) => {
    try { await SM.setDoc(SM.doc(SM.db, 'goals', data.uid), patch, { merge: true }); message = 'Saved'; return true; }
    catch (e) { console.warn(e); message = 'Not saved. Check your connection.'; return false; }
  };
  const stored = (date) => data.goal.days?.[date]?.tasks;
  const view = (date) => stored(date) || (date >= ymd(new Date()) ? generate({ ...data, date }) : {});
  // Saves a whole day's tasks, with any changes, keeping what is already there
  async function write(date, changes) {
    const tasks = { ...view(date), ...changes };
    const ok = await save({ days: { [date]: { tasks } } });
    if (ok) ((data.goal.days ||= {})[date] ||= {}).tasks = tasks;
    return ok;
  }

  async function open() {
    const uid = SM.uid(); if (!uid) return;
    const mine = ++turn; week = 0; message = ''; frame(); el('p', '', 'Loading…', body);
    try {
      const list = async (ref) => (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id }));
      const own = (n) => list(SM.collection(SM.db, 'users', uid, n));
      const [goal, history, mistakes, work] = await Promise.all([SM.getDoc(SM.doc(SM.db, 'goals', uid)).then(s => s.data() || {}), own('history'), own('mistakes'),
        list(SM.query(SM.collection(SM.db, 'assignments'), SM.where('studentId', '==', uid))).catch(() => [])]);
      if (mine !== turn || SM.uid() !== uid || !document.getElementById('smPlan')) return;
      data = { uid, goal, history, mistakes, work };
    } catch (e) { console.warn(e); if (mine !== turn) return; frame(); el('p', '', 'Could not load your plan. Check your connection.', body); btn(body, 'Try again', open); return; }
    const today = ymd(new Date()), made = generate({ ...data, date: today });
    // Today is fixed once made; only missing tasks (such as a new assignment) are added
    if (Object.keys(made).some(id => !stored(today)?.[id] && (id === 'vocab' || id === 'assignment'))) await write(today, { ...made, ...stored(today) });
    draw();
  }

  function draw() {
    frame();
    const { goal } = data, today = ymd(new Date());
    const status = el('p', 'sm-dim', message, body); status.setAttribute('role', 'status');
    if (goal.notify !== false) {
      const pending = live(stored(today)).filter(([, t]) => !t.done).length, soon = data.work.filter(a => a.status !== 'submitted' && a.due && a.due <= add(today, 3));
      if (pending || soon.length) {
        const c = card(body, 'Reminders');
        if (pending) el('p', '', `${pending} tasks left today${goal.time_pref ? `. Your preferred time: ${goal.time_pref}` : ''}.`, c);
        soon.forEach(a => el('p', '', `${a.title} ${a.due < today ? 'was due' : 'is due'} ${a.due}`, c));
      }
    }
    preferences(goal);
    const start = add(today, week * 7 - parse(today).getDay()), dates = Array.from({ length: 7 }, (_, i) => add(start, i));
    const saved = dates.flatMap(d => live(stored(d))), done = saved.filter(([, t]) => t.done).length;
    const head = card(body, `Week of ${start}`);
    el('p', '', saved.length ? `${done} of ${saved.length} saved tasks done (${Math.round(100 * done / saved.length)}%)` : 'No saved tasks in this week yet.', head);
    el('i', '', undefined, el('div', 'sm-bar', undefined, head)).style.width = (saved.length ? 100 * done / saved.length : 0) + '%';
    btn(head, 'Previous week', () => { week--; draw(); }); btn(head, 'This week', () => { week = 0; draw(); }); btn(head, 'Next week', () => { week++; draw(); });
    if (goal.testDate) el('p', 'sm-dim', goal.testDate < today ? 'Your test date has passed. Set a new one to plan further.' : `Test date: ${goal.testDate}`, head);
    const grid = el('div', 'pl-week', undefined, body);
    dates.forEach(date => {
      const c = card(grid, `${DAYS[parse(date).getDay()]} ${date.slice(5)}${date === today ? ' (today)' : ''}`); if (date === today) c.classList.add('pl-today');
      const tasks = live(view(date));
      if (date > today && !stored(date) && tasks.length) el('div', 'sm-dim', 'Preview: updates as you progress', c);
      if (date === goal.testDate) el('b', '', 'SAT test day', c);
      if (!tasks.length) el('p', 'sm-dim', date < today ? 'Nothing saved.' : 'No study planned.', c);
      tasks.forEach(([id, t]) => {
        const row = el('div', 'pl-task', undefined, c), label = el('label', '', undefined, row), box = el('input', '', undefined, label);
        box.type = 'checkbox'; box.checked = !!t.done; box.disabled = date > today; label.append(` ${t.title}`);
        el('div', 'sm-dim', [t.domain, t.skill, t.activity, `${t.min} min`].filter(Boolean).join(' · '), row);
        box.onchange = async () => { await write(date, { [id]: { ...t, done: box.checked } }); draw(); };
        btn(row, 'Open', () => go(t));
        if (!t.done) {
          const to = el('input', '', undefined, row); to.type = 'date'; to.min = today; to.setAttribute('aria-label', `Move ${t.title} to`); to.style.width = 'auto';
          to.onchange = async () => {
            if (!to.value || to.value === date || to.value < today) return;
            const copy = { ...t, done: false, from: date }; delete copy.moved;
            // Add to the new day first, so a failure can never lose the task
            const newId = `m_${date}_${id}`.slice(0, 80);
            const target = stored(to.value) ? { [newId]: copy } : { ...view(to.value), [newId]: copy };
            if (await write(to.value, target)) await write(date, { [id]: { ...t, moved: to.value } });
            draw();
          };
        }
      });
    });
    const own = card(body, 'Add a personal task'), title = el('input', '', undefined, own), when = el('input', '', undefined, own), mins = el('input', '', undefined, own);
    title.placeholder = 'Task'; title.maxLength = 100; title.setAttribute('aria-label', 'Task'); when.type = 'date'; when.min = today; when.value = today; when.setAttribute('aria-label', 'Date'); mins.type = 'number'; mins.min = 5; mins.max = 240; mins.value = 20; mins.setAttribute('aria-label', 'Minutes');
    btn(own, 'Add task', async () => {
      if (!title.value.trim() || !when.value || when.value < today) { status.textContent = 'Give the task a name and a date from today.'; return; }
      await write(when.value, { [`own_${Date.now()}`]: { title: title.value.trim(), activity: 'Personal task', page: 'home', min: Number(mins.value) || 20, done: false } }); draw();
    }, true);
  }

  function preferences(goal) {
    const d = el('details', 'sm-card', undefined, body); el('summary', '', 'Availability and preferences', d); d.open = !goal.studyDays;
    const grid = el('div', 'sm-grid', undefined, d), field = (label, type, value) => { const i = el('input', '', undefined, el('label', '', label, grid)); i.type = type; i.value = value ?? ''; return i; };
    const date = field('SAT test date', 'date', goal.testDate), target = field('Target score', 'number', goal.target || ''), mins = field('Minutes per study day', 'number', goal.minutes || 30);
    Object.assign(target, { min: 400, max: 1600, step: 10 }); Object.assign(mins, { min: 10, max: 240 });
    const time = el('select', '', undefined, el('label', '', 'Preferred time', grid));
    ['', 'Morning', 'Afternoon', 'Evening'].forEach(v => { el('option', '', v || 'Any time', time).value = v; }); time.value = goal.time_pref || '';
    const checks = (label, items, chosen) => {
      el('p', '', label, d);
      return items.map(([v, t]) => { const l = el('label', '', undefined, d), c = el('input', '', undefined, l); c.type = 'checkbox'; c.value = v; c.checked = chosen.includes(v); l.style.display = 'inline-block'; l.style.marginRight = '12px'; l.append(' ' + t); return c; });
    };
    const days = checks('Study days', DAYS.map((t, i) => [i, t]), goal.studyDays || [0, 1, 2, 3, 4]);
    const rw = checks('Reading and Writing priorities', DOMAINS.rw.map(x => [x, x]), goal.rwPriority || (goal.focus || []));
    const math = checks('Math priorities', DOMAINS.math.map(x => [x, x]), goal.mathPriority || (goal.focus || []));
    const notify = checks('Reminders', [['on', 'Show reminders on this site']], goal.notify === false ? [] : ['on'])[0];
    el('p', 'sm-dim', 'Changes apply to days not saved yet. Completed and saved tasks stay. A plan does not guarantee a score.', d);
    const pick = (l) => l.filter(c => c.checked).map(c => c.value);
    btn(d, 'Save preferences', async () => {
      if (!target.checkValidity() || !mins.checkValidity()) { message = 'Check the target score and minutes.'; return draw(); }
      const patch = { testDate: date.value, target: Number(target.value) || 0, minutes: Number(mins.value) || 30, time_pref: time.value, studyDays: pick(days).map(Number), rwPriority: pick(rw), mathPriority: pick(math), focus: [...pick(rw), ...pick(math)], notify: notify.checked };
      if (await save(patch)) Object.assign(data.goal, patch);
      draw();
    }, true);
  }
  addEventListener('keydown', e => { if (document.getElementById('smPlan')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMPlanner = { open, close, go, generate, reset() { turn++; close(); data = null; } };
})();
