// Student dashboard. Reads only the signed-in student's records through window.SM (set up in index.html).
(() => {
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const day = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dateOf = (r) => { const d = r.at?.toDate?.(); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''; };
  const pct = (list) => list.length ? Math.round(100 * list.filter(x => x.correct).length / list.length) : null;
  const show = (v) => v === null ? 'No data' : v + '%';
  let turn = 0, asked = '';

  const save = (data) => SM.setDoc(SM.doc(SM.db, 'goals', SM.uid()), data, { merge: true });
  function card(parent, title) { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; }
  function btn(parent, text, fn, main) { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.onclick = fn; return b; }
  function bar(parent, label, value) {
    el('div', 'sm-row', `${label}: ${show(value)}`, parent);
    el('i', '', undefined, el('div', 'sm-bar', undefined, parent)).style.width = (value || 0) + '%';
  }

  // Today's tasks are made once per study day from the student's own records, then saved
  function makeTasks(goal, history, mistakes, work) {
    const total = goal.minutes || 30, tasks = {};
    const domains = [...new Set(history.filter(r => r.domain !== 'Vocabulary').map(r => r.domain))].sort((a, b) => pct(history.filter(r => r.domain === a)) - pct(history.filter(r => r.domain === b)));
    const weak = (goal.focus || []).find(f => f !== 'Vocabulary') || domains[0];
    tasks.practice = { title: weak ? `Practise ${weak}` : 'Practise 10 questions', page: 'set', min: Math.round(total * 0.5) };
    tasks.vocab = { title: 'Review vocabulary words', page: 'flashcards', min: Math.round(total * 0.3) };
    if (mistakes.some(m => !m.understood)) tasks.mistakes = { title: 'Retry saved mistakes', page: 'mistakes', min: Math.round(total * 0.2) };
    if (work[0]) tasks.assignment = { title: `Assignment: ${work[0].title}`, page: 'classroom', min: 15 };
    return tasks;
  }

  async function render() {
    const box = document.getElementById('homeDash'), uid = window.SM?.uid();
    if (!box || !uid) return;
    const mine = ++turn;
    if (!box.childElementCount) el('p', 'sm-dim', 'Loading your dashboard…', box);
    const stale = () => mine !== turn || SM.uid() !== uid;
    let failed = false;
    const list = async (ref) => { try { return (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id })); } catch (e) { failed = true; return []; } };
    const own = (name) => list(SM.collection(SM.db, 'users', uid, name));
    const forMe = (name) => list(SM.query(SM.collection(SM.db, name), SM.where('studentId', '==', uid)));
    let goal;
    try { goal = (await SM.getDoc(SM.doc(SM.db, 'goals', uid))).data() || {}; }
    catch (e) { if (!stale()) { box.replaceChildren(); el('p', 'sm-dim', 'Could not load your profile. Check your connection.', box); btn(box, 'Try again', render); } return; }
    const [history, results, mistakes, work, sessions] = await Promise.all([own('history'), own('results'), own('mistakes'), forMe('assignments'), forMe('sessions')]);
    if (stale()) return;
    const openWork = work.filter(a => a.status !== 'submitted').sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
    const today = day();
    let plan = goal.days?.[today]?.tasks;
    const studyDay = (goal.studyDays || [0, 1, 2, 3, 4, 5, 6]).includes(new Date().getDay());
    const addPlan = async () => { plan = { ...(window.SMPlanner ? SMPlanner.generate({ goal, history, mistakes, work: openWork, date: today }) : makeTasks(goal, history, mistakes, openWork)), ...plan }; (goal.days ||= {})[today] = { tasks: plan }; await save({ days: { [today]: { tasks: plan } } }); };
    if (!plan?.vocab && goal.onboarded && studyDay && !failed) { try { await addPlan(); } catch (e) { failed = true; } }
    if (stale()) return;
    box.replaceChildren();
    const name = goal.name || SM.name();
    document.getElementById('homeHello').textContent = `Welcome, ${name}`;
    if (failed) el('p', 'sm-dim', 'Some records could not be loaded, so figures may be incomplete.', box);

    const week = Array.from({ length: 7 }, (_, i) => day(i)), before = Array.from({ length: 7 }, (_, i) => day(i + 7));
    const inDays = (set) => history.filter(r => set.includes(dateOf(r)));
    const tasksOn = (d) => Object.values(goal.days?.[d]?.tasks || {}).filter(t => !t.moved);
    const doneOn = (d) => tasksOn(d).filter(t => t.done).length;
    const active = (d) => doneOn(d) > 0 || history.some(r => dateOf(r) === d);
    let streak = 0; for (let i = active(today) ? 0 : 1; i < 366 && active(day(i)); i++) streak++;
    const minutes = Object.values(goal.time || {}).reduce((a, b) => a + b, 0);
    const left = goal.testDate ? Math.ceil((new Date(goal.testDate + 'T00:00') - new Date(today + 'T00:00')) / 86400000) : null;
    const stats = el('div', 'sm-grid', undefined, box);
    [['Target score', goal.target || 'Not set', goal.current ? `Your estimate now: ${goal.current}` : 'Edit in your profile'],
     ['Test countdown', left === null ? 'Not set' : left < 0 ? 'Date passed' : `${left} days`, goal.testDate || 'Add a test date'],
     ['Study streak', `${streak} ${streak === 1 ? 'day' : 'days'}`, 'Days with answers or finished tasks'],
     ['Study hours', (minutes / 60).toFixed(1), 'Active time on this site from now on'],
     ['Questions', history.length, `${inDays(week).length} this week`],
     ['Accuracy', show(pct(history)), `${SM.words()} words mastered`]
    ].forEach(([label, value, note]) => { const c = card(stats); el('div', 'sm-dim', label, c); el('div', 'sm-big', String(value), c); el('div', 'sm-dim', note, c); });

    const quick = card(box, 'Quick actions');
    let paused = false; try { paused = !!localStorage.getItem(`sat_exam_${uid}`); } catch (e) { /* storage blocked */ }
    if (paused) btn(quick, 'Continue mock exam', () => goTo('tests'), true);
    [['Start practice', 'set'], ['Diagnostic test', 'diagnostic'], ['Mock exams', 'tests'], ['Vocabulary', 'practice'], ['Review mistakes', 'mistakes'], ['Assignments', 'classroom'], ['Study planner', 'planner']].forEach(([t, p]) => btn(quick, t, () => goTo(p)));

    const two = el('div', 'sm-two', undefined, box);
    const todo = card(two, 'Today’s study plan');
    const entries = Object.entries(plan || {}).filter(([, t]) => !t.moved);
    if (entries.length) {
      bar(todo, `${doneOn(today)} of ${entries.length} done`, Math.round(100 * doneOn(today) / entries.length));
      entries.forEach(([id, t]) => {
        const row = el('div', 'sm-row', undefined, todo), label = el('label', '', undefined, row), check = el('input', '', undefined, label);
        check.type = 'checkbox'; check.checked = !!t.done; label.append(` ${t.title} (${t.min} min)`);
        check.onchange = async () => { t.done = check.checked; try { await save({ days: { [today]: { tasks: { [id]: { done: t.done } } } } }); } catch (e) { t.done = !t.done; } render(); };
        btn(row, 'Open', () => window.SMPlanner ? SMPlanner.go(t) : goTo(t.page));
      });
    } else {
      el('p', 'sm-dim', goal.onboarded ? 'No tasks today. This is not one of your study days.' : 'Finish your profile to get a daily plan.', todo);
      if (goal.onboarded) btn(todo, 'Add tasks anyway', async () => { try { await addPlan(); render(); } catch (e) { el('p', 'sm-dim', 'Could not save.', todo); } });
    }
    const unfinished = week.slice(1).flatMap(d => tasksOn(d).filter(t => !t.done).map(t => ({ ...t, d })));
    if (goal.notify !== false && entries.some(([, t]) => !t.done)) el('p', 'sm-dim', 'Reminder: you have study tasks left today.', todo);
    if (unfinished.length) { el('div', 'sm-dim', `Unfinished from the last 6 days: ${unfinished.length}`, todo); unfinished.slice(0, 3).forEach(t => btn(todo, `${t.d.slice(5)}: ${t.title}`, () => goTo(t.page))); }
    if (goal.plan) el('p', 'sm-dim', `My notes: ${goal.plan}`, todo).style.whiteSpace = 'pre-line';

    const activity = card(two, 'This week');
    const weekTasks = Array.from({ length: new Date().getDay() + 1 }, (_, i) => tasksOn(day(i))).flat();
    el('div', 'sm-row', `Plan this week: ${weekTasks.filter(t => t.done).length} of ${weekTasks.length} tasks done`, activity);
    const counts = week.concat(before).map(d => history.filter(r => dateOf(r) === d).length).reverse(), top = Math.max(1, ...counts);
    el('div', 'sm-dim', 'Questions answered per day, last 14 days', activity);
    const chart = el('div', 'sm-chart', undefined, activity); chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', `Daily questions, oldest first: ${counts.join(', ')}`);
    counts.forEach((n, i) => { const b = el('i', '', undefined, chart); b.style.height = 100 * n / top + '%'; b.title = `${n} questions, ${13 - i} days ago`; });
    el('div', 'sm-row', `Study time this week: ${week.reduce((a, d) => a + (goal.time?.[d] || 0), 0)} min`, activity);
    const now = pct(inDays(week)), prev = pct(inDays(before));
    el('div', 'sm-row', now === null || prev === null ? 'Change from last week: not enough data yet' : `Accuracy change from last week: ${now - prev >= 0 ? 'up' : 'down'} ${Math.abs(now - prev)} points`, activity);

    const sides = el('div', 'sm-two', undefined, box);
    [['Reading and Writing', 'rw'], ['Math', 'math']].forEach(([title, key]) => {
      const c = card(sides, title), rows = history.filter(r => r.section === key && r.domain !== 'Vocabulary');
      el('div', 'sm-big', show(pct(rows)), c);
      [...new Set(rows.map(r => r.domain))].forEach(d => bar(c, d, pct(rows.filter(r => r.domain === d))));
      const skills = [...new Set(rows.map(r => r.skill).filter(Boolean))].map(s => [s, pct(rows.filter(r => r.skill === s))]).sort((a, b) => b[1] - a[1]);
      if (skills.length) { el('div', 'sm-row', `Strongest: ${skills[0][0]} (${skills[0][1]}%)`, c); if (skills.length > 1) el('div', 'sm-row', `Needs work: ${skills.at(-1)[0]} (${skills.at(-1)[1]}%)`, c); }
      if (!rows.length) el('p', 'sm-dim', 'Answer some questions to see this.', c);
    });

    const lists = el('div', 'sm-two', undefined, box);
    const fill = (title, items, empty, page) => { const c = card(lists, title); items.forEach(t => el('div', 'sm-row', t, c)); if (!items.length) el('p', 'sm-dim', empty, c); if (page) btn(c, 'Open', () => goTo(page)); };
    const recent = [...history].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
    fill('Upcoming', openWork.slice(0, 4).map(a => `${a.title}${a.due ? ', due ' + a.due : ''}`).concat(sessions.filter(s => new Date(s.when) > new Date()).map(s => `Session: ${s.title}, ${s.when.replace('T', ' ')}`), work.filter(a => a.feedback).slice(0, 2).map(a => `Feedback on ${a.title}`)), 'Nothing scheduled.', 'classroom');
    fill('Recently completed tests', [...results].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)).slice(0, 3).map(r => `${r.title}. R&W ${r.rw}. Math ${r.math}`), 'No finished tests yet.', 'progress');
    fill('Recent activity', recent.slice(0, 5).map(r => `${dateOf(r)} ${r.domain}: ${r.correct ? 'correct' : 'incorrect'}`), 'No activity yet.');

    const next = card(box, 'Continue learning');
    const due = SM.due();
    const [text, page] = openWork.length ? [`Finish your assignment: ${openWork[0].title}`, 'classroom'] : due ? [`Review ${due} words that are due`, 'flashcards']
      : recent[0]?.domain === 'Vocabulary' ? ['Carry on with vocabulary', 'practice'] : [recent[0] ? `Carry on with ${recent[0].domain}` : 'Answer your first practice questions', 'set'];
    btn(next, text, () => goTo(page), true);
    const profile = card(box, 'Your profile');
    el('p', 'sm-dim', [name, goal.grade && `Grade ${goal.grade}`, goal.minutes && `${goal.minutes} min per study day`].filter(Boolean).join(', '), profile);
    const edit = () => SMOnboarding.open({ name, ...goal }, async (data) => { await save(data); render(); });
    btn(profile, 'Edit profile', edit);
    if (!goal.onboarded && asked !== uid && !failed && SM.role() !== 'superAdmin') { asked = uid; edit(); }
  }

  // Counts a minute of study only while the page is visible and recently used
  let touched = 0;
  ['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, () => { touched = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    if (window.SM?.uid() && document.visibilityState === 'visible' && Date.now() - touched < 120000) save({ time: { [day()]: SM.increment(1) } }).catch(() => {});
  }, 60000);
  window.SMDashboard = { render, reset() { turn++; asked = ''; document.getElementById('homeDash')?.replaceChildren(); window.SMOnboarding?.close(); } };
})();
