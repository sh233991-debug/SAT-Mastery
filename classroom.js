// Tutoring Classroom over assignments, sessions, privateNotes, live/{studentId} and resources.
(() => {
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const rich = (parent, text) => { const d = el('div', '', undefined, parent); SM.rich(d, text); return d; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const input = (parent, label, type = 'text', value = '') => { const l = el('label', '', label, parent), i = el(type === 'area' ? 'textarea' : 'input', '', undefined, l); if (type !== 'area') i.type = type; i.value = value; return i; };
  const choose = (parent, label, pairs) => { const s = el('select', '', undefined, el('label', '', label, parent)); pairs.forEach(([v, t]) => { el('option', '', t, s).value = v; }); return s; };
  const checks = (parent, label, pairs) => { el('p', '', label, parent); return pairs.map(([v, t]) => { const l = el('label', '', undefined, parent), c = el('input', '', undefined, l); c.type = 'checkbox'; c.value = v; l.append(' ' + t); return c; }); };
  const picked = (boxes) => boxes.filter(b => b.checked).map(b => b.value);
  const REPORT = [['topics', 'Topics covered'], ['difficulties', 'Student difficulties'], ['improved', 'Skills improved'], ['homework', 'Homework'], ['nextObjectives', 'Next session objectives'], ['summary', 'Summary']];
  let me = '', staff = false, data = null, body, turn = 0, stops = [];

  const stop = () => { stops.forEach(s => s()); stops = []; };
  function close() { stop(); document.getElementById('smClass')?.remove(); }
  function frame(title) {
    stop();
    if (!document.getElementById('smClass')) {
      const root = el('div', '', undefined, document.body); root.id = 'smClass'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Tutoring classroom');
      const head = el('header', '', undefined, root); el('strong', '', '', head).id = 'clTitle'; btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    document.getElementById('clTitle').textContent = title; body.replaceChildren();
  }
  const list = async (ref) => (await SM.getDocs(ref)).docs.map(d => ({ ...d.data(), id: d.id }));
  const where = (name, field, value) => list(SM.query(SM.collection(SM.db, name), SM.where(field, '==', value)));
  const one = async (...path) => (await SM.getDoc(SM.doc(SM.db, ...path))).data();
  const put = (path, value, merge = true) => SM.setDoc(SM.doc(SM.db, ...path), value, { merge });
  const fresh = () => SM.doc(SM.collection(SM.db, 'sessions')).id;
  const nameOf = (id) => data.students.find(s => s.id === id)?.name || 'Student';
  async function act(status, fn, after) {
    status.textContent = 'Saving…';
    try { await fn(); status.textContent = 'Saved'; if (after) await after(); }
    catch (e) { console.warn(e); status.textContent = 'Not saved. Check your connection and that the latest rules are published.'; }
  }
  const note = (parent) => { const p = el('p', 'sm-dim', '', parent); p.setAttribute('role', 'status'); return p; };

  async function open() {
    if (!SM.uid()) return;
    me = SM.uid(); staff = ['tutor', 'superAdmin'].includes(SM.role()); const mine = ++turn;
    frame('Classroom'); el('p', '', 'Loading…', body);
    try {
      const field = staff ? 'tutorId' : 'studentId';
      const [assignments, sessions, resources] = await Promise.all([where('assignments', field, me), where('sessions', field, me), list(SM.collection(SM.db, 'resources'))]);
      let students = [], tests = [], questions = [];
      if (staff) {
        if (SM.role() === 'superAdmin') students = (await list(SM.collection(SM.db, 'profiles'))).filter(p => p.id !== me);
        else students = await Promise.all((await where('links', 'tutorId', me)).map(async l => ({ name: 'Student', ...(await one('profiles', l.id)), id: l.id })));
        [tests, questions] = await Promise.all([where('tests', 'status', 'published'), where('questions', 'status', 'published')]);
      }
      if (mine !== turn || SM.uid() !== me || !document.getElementById('smClass')) return;
      data = { assignments, sessions, resources, students, tests, questions };
    } catch (e) { console.warn(e); if (mine !== turn) return; frame('Classroom'); el('p', '', 'Could not load the classroom. Check your connection and the latest rules.', body); btn(body, 'Try again', open); return; }
    home();
  }

  function home() {
    frame(staff ? 'Tutor dashboard' : 'My classroom');
    if (!staff) {
      workspaceStudent();
    } else {
      const c = card(body, 'My students');
      if (SM.role() === 'superAdmin') btn(c, 'People, roles and tutor links', () => { close(); SM.people(); });
      data.students.forEach(s => btn(el('div', 'sm-row', s.name || s.email, c), 'Open profile', () => profile(s.id)));
      if (!data.students.length) el('p', '', 'No students are assigned to you yet.', c);
      else { btn(c, 'Teaching workspace', () => workspace(), true); newSession(); newAssignment(); }
    }
    sessionList(card(body, 'Sessions'), data.sessions);
    const c = card(body, 'Assignments');
    [...data.assignments].sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9'))).forEach(a => assignment(c, a));
    if (!data.assignments.length) el('p', '', 'No assignments yet.', c);
  }

  function newSession() {
    const d = el('details', 'sm-card', undefined, body); el('summary', '', 'Schedule a session', d);
    const who = checks(d, 'Student or group', data.students.map(s => [s.id, s.name || s.email]));
    const title = input(d, 'Session title'), when = input(d, 'Date and time', 'datetime-local'), goals = input(d, 'Lesson objectives', 'area');
    const qs = checks(d, 'Questions for this session', data.questions.map(q => [q.id, `${q.domain}: ${String(q.prompt).replace(/<[^>]*>/g, ' ').slice(0, 50)}`]));
    const res = checks(d, 'Resources for this session', data.resources.map(r => [r.id, r.title]));
    const status = note(d);
    btn(d, 'Schedule', (e) => {
      const ids = picked(who);
      if (!ids.length || !title.value.trim() || !when.value) { status.textContent = 'Choose a student, a title and a time.'; return; }
      e.target.disabled = true;
      const groupId = fresh();
      act(status, async () => { for (const studentId of ids) await put(['sessions', fresh()], { studentId, tutorId: me, groupId, title: title.value.trim(), when: when.value, objectives: goals.value, materials: { questions: picked(qs), resources: picked(res) }, summary: '' }, false); }, open);
    }, true);
  }

  function sessionList(parent, sessions) {
    [...sessions].sort((a, b) => String(b.when).localeCompare(String(a.when))).forEach(s => {
      const d = el('details', '', undefined, parent); el('summary', 'sm-row', `${s.title}, ${String(s.when).replace('T', ' ')}${staff ? ', ' + nameOf(s.studentId) : ''}`, d).style.display = 'list-item';
      d.ontoggle = async () => {
        if (!d.open || d.childElementCount > 1) return;
        const box = el('div', '', undefined, d);
        if (s.objectives) el('p', '', `Objectives: ${s.objectives}`, box);
        data.resources.filter(r => s.materials?.resources?.includes(r.id)).forEach(r => link(box, r));
        if (!staff) { REPORT.forEach(([k, label]) => { if (s[k]) el('p', '', `${label}: ${s[k]}`, box); }); return; }
        let secret = ''; try { secret = (await one('privateNotes', s.id))?.text || ''; } catch (e) { /* no note yet */ }
        const when = input(box, 'Date and time', 'datetime-local', s.when), fields = REPORT.map(([k, label]) => [k, input(box, `${label} (student can see)`, 'area', s[k] || '')]);
        const hidden = input(box, 'Private lesson notes', 'area', secret), status = note(box);
        btn(box, 'Save session record', () => act(status, async () => {
          const patch = { when: when.value || s.when, ...Object.fromEntries(fields.map(([k, i]) => [k, i.value])) };
          await put(['sessions', s.id], patch); await put(['privateNotes', s.id], { tutorId: me, text: hidden.value }); Object.assign(s, patch);
        }), true);
        btn(box, 'Open workspace', () => workspace(s));
        btn(box, 'Cancel session', () => { if (confirm('Cancel this session?')) act(status, () => SM.writeBatch(SM.db).delete(SM.doc(SM.db, 'sessions', s.id)).commit(), open); });
      };
    });
    if (!sessions.length) el('p', '', 'No sessions yet.', parent);
  }
  function link(parent, r) {
    if (!/^https:\/\//i.test(r.url)) return;
    const a = el('a', 'sm-btn', r.title, parent); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  }

  function newAssignment() {
    const d = el('details', 'sm-card', undefined, body); el('summary', '', 'Create an assignment', d);
    const who = checks(d, 'Students', data.students.map(s => [s.id, s.name || s.email]));
    const batches = [...new Set(VOCAB_DATA.map(w => w.batch))];
    const what = choose(d, 'Type', [['custom|', 'Custom homework'], ...data.tests.map(t => [`${t.modules ? 'full' : 'set'}|${t.id}`, `${t.modules ? 'Mock exam' : 'Practice set'}: ${t.title}`]),
      ...batches.map(n => [`vocab|batch:${n}`, `Vocabulary batch ${n}`]), ['vocab|words', 'Vocabulary: words I choose'], ...data.resources.map(r => [`resource|${r.id}`, `Resource: ${r.title}`])]);
    const wordList = input(d, 'Words, separated by commas (only for words I choose)', 'area');
    const title = input(d, 'Title'), text = input(d, 'Instructions', 'area'), due = input(d, 'Due date', 'date'), status = note(d);
    btn(d, 'Assign', (e) => {
      const ids = picked(who); let [testKind, testId] = what.value.split('|');
      if (testId === 'words') {
        const names = wordList.value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), found = VOCAB_DATA.filter(w => names.includes(w.word.toLowerCase()));
        if (!found.length || found.length < new Set(names).size) { status.textContent = 'Some words are not in the list. Check the spelling.'; return; }
        testId = 'words:' + found.map(w => w.id).join(',');
      }
      if (!ids.length || !title.value.trim()) { status.textContent = 'Choose a student and add a title.'; return; }
      e.target.disabled = true;
      act(status, async () => { for (const studentId of ids) await put(['assignments', fresh()], { studentId, studentName: nameOf(studentId), tutorId: me, title: title.value.trim(), instructions: text.value, due: due.value, status: 'assigned', testKind: testKind === 'custom' ? '' : testKind, testId, createdAt: SM.serverTimestamp() }, false); }, open);
    }, true);
  }
  function vocabWords(id) {
    const [kind, value = ''] = String(id).split(':');
    const ids = value.split(',').map(Number);
    return VOCAB_DATA.filter(w => kind === 'batch' ? w.batch === ids[0] : ids.includes(w.id));
  }
  function assignment(parent, a) {
    const box = el('div', 'sm-row', undefined, parent); box.style.display = 'block';
    const late = a.status !== 'submitted' && a.due && a.due < new Date().toLocaleDateString('en-CA');
    el('b', '', `${a.title}: ${a.status}${late ? ', overdue' : ''}${a.due ? `, due ${a.due}` : ''}${staff ? `, ${a.studentName}` : ''}`, box);
    if (a.instructions) el('p', '', a.instructions, box);
    if (a.testKind === 'resource') data.resources.filter(r => r.id === a.testId).forEach(r => link(box, r));
    const words = a.testKind === 'vocab' ? vocabWords(a.testId) : [];
    if (words.length) { const d = el('details', '', undefined, box); el('summary', '', `Vocabulary: ${words.length} words`, d); words.forEach(w => el('div', '', `${w.word}: ${w.meaning}`, d)); }
    const status = note(box);
    if (staff) {
      if (a.response) el('p', '', `Response: ${a.response}`, box);
      if (a.testKind === 'full' || a.testKind === 'set') btn(box, 'Show results', () => act(status, async () => {}, async () => {
        if (a.testKind === 'full') {
          const rows = (await list(SM.collection(SM.db, 'users', a.studentId, 'results'))).filter(r => r.testId === a.testId);
          status.textContent = rows.length ? rows.map(r => `Reading and Writing: ${r.rw}. Math: ${r.math}.`).join(' | ') : 'Not taken yet.';
        } else {
          const ids = data.tests.find(t => t.id === a.testId)?.questionIds || [], since = a.createdAt?.seconds || 0;
          const rows = (await list(SM.collection(SM.db, 'users', a.studentId, 'history'))).filter(h => ids.includes(h.qid) && (h.at?.seconds || 0) >= since);
          status.textContent = rows.length ? `${rows.filter(r => r.correct).length} of ${rows.length} answers correct since assigned.` : 'No answers yet.';
        }
      }));
      if (words.length) btn(box, 'Show review progress', () => act(status, async () => {}, async () => {
        const since = a.createdAt?.seconds || 0, wanted = new Set(words.map(w => 'vocab_' + w.id));
        const rows = (await list(SM.collection(SM.db, 'users', a.studentId, 'history'))).filter(h => wanted.has(h.qid) && (h.at?.seconds || 0) >= since);
        status.textContent = `${new Set(rows.map(h => h.qid)).size} of ${words.length} words reviewed, ${rows.filter(h => h.correct).length} of ${rows.length} answers correct.`;
      }));
      const fb = input(box, 'Feedback', 'area', a.feedback || '');
      btn(box, 'Save feedback', () => act(status, () => put(['assignments', a.id], { feedback: fb.value })));
    } else {
      if (a.feedback) el('p', '', `Feedback: ${a.feedback}`, box);
      if (words.length) btn(box, 'Review these words', () => { close(); window.SMVocab.open({ ids: words.map(w => w.id) }); });
      if (a.testKind === 'full') btn(box, 'Open mock exams', () => { close(); window.goTo('tests'); });
      if (a.testKind === 'set') btn(box, 'Open practice set', () => { close(); window.SMPractice.open({ set: a.testId }); });
      const answer = input(box, 'Your answer or note', 'area', a.response || '');
      btn(box, 'Submit', () => act(status, () => put(['assignments', a.id], { response: answer.value, status: 'submitted', submittedAt: SM.serverTimestamp() }), open), true);
    }
  }

  async function profile(id) {
    const mine = ++turn; frame(nameOf(id)); el('p', '', 'Loading…', body);
    let history, results, goal, notes;
    try {
      [history, results, goal] = await Promise.all([list(SM.collection(SM.db, 'users', id, 'history')), list(SM.collection(SM.db, 'users', id, 'results')), one('goals', id)]);
      notes = await Promise.all(data.sessions.filter(s => s.studentId === id).map(async s => { try { const n = await one('privateNotes', s.id); return n?.text ? `${s.title}: ${n.text}` : ''; } catch (e) { return ''; } }));
    } catch (e) { console.warn(e); if (mine !== turn) return; frame(nameOf(id)); el('p', '', 'Could not load this student. Publish the latest rules.', body); btn(body, 'Back', home); return; }
    if (mine !== turn || !document.getElementById('smClass')) return;
    frame(goal?.name || nameOf(id)); btn(el('div', '', undefined, body), 'Back', home);
    const s = SMAnalytics.compute({ history: history.map(h => ({ ...h, docId: h.id })), results: results.map(r => ({ ...r, docId: r.id })), goal: goal || {} });
    const info = card(body, 'Student');
    [`Grade: ${goal?.grade || 'not given'}`, `Target: ${goal?.target || 'not set'}`, `Test date: ${goal?.testDate || 'not set'}`, `Answered: ${s.total}, accuracy ${s.overall.pct ?? 'no data'}${s.overall.pct === null ? '' : '%'}`].forEach(t => el('div', 'sm-row', t, info));
    btn(info, 'Open Mistake Notebook', () => { close(); SMMistakes.open(id); }, true);
    const two = el('div', 'sm-two', undefined, body);
    const block = (title, rows, empty) => { const c = card(two, title); rows.forEach(t => el('div', 'sm-row', t, c)); if (!rows.length) el('p', 'sm-dim', empty, c); };
    const group = (field) => [...new Set(s.rows.map(r => r[field]).filter(Boolean))].map(v => { const l = s.rows.filter(r => r[field] === v); return [v, Math.round(100 * l.filter(r => r.correct).length / l.length), l.length]; }).sort((a, b) => a[1] - b[1]);
    block('Domain performance', group('domain').map(([v, p, n]) => `${v}: ${p}% of ${n}`), 'No answers yet.');
    block('Weakest skills (under 70%)', group('skill').filter(x => x[1] < 70).slice(0, 6).map(([v, p, n]) => `${v}: ${p}% of ${n}`), 'None under 70% so far.');
    block('Diagnostic history', s.diagnostics.map(r => `${r.title}: ${r.pct}% (${r.right} of ${r.total})`), 'No diagnostics yet.');
    block('Recent practice sessions', s.sessions.slice(0, 6).map(x => `${new Date(Number(x.id.split('_')[1])).toLocaleDateString()}: ${x.pct}% of ${x.n}`), 'No practice sessions yet.');
    block('My private notes', notes.filter(Boolean), 'No notes yet.');
    sessionList(card(body, 'Session history'), data.sessions.filter(x => x.studentId === id));
    const c = card(body, 'Assignments'); const own = data.assignments.filter(a => a.studentId === id); own.forEach(a => assignment(c, a)); if (!own.length) el('p', '', 'No assignments yet.', c);
  }

  // What both sides see; the tutor writes it to live/{studentId}
  function board(box, d, ref, teaching) {
    box.replaceChildren();
    if (!d?.prompt) { el('p', 'sm-dim', 'No question is being shared.', box); return; }
    if (d.position) el('div', 'sm-dim', d.position, box);
    if (d.passage) rich(box, d.passage); rich(box, d.prompt);
    const send = async (answer) => { try { await SM.setDoc(ref, { answer }, { merge: true }); } catch (e) { el('p', '', 'Answer not sent.', box); } };
    (d.choices || []).forEach((t, n) => {
      const l = 'ABCD'[n], b = el('button', 'dg-choice', undefined, box); b.setAttribute('aria-pressed', d.answer === l); el('b', '', l, b); rich(b, t);
      if (teaching) b.disabled = true; else b.onclick = () => send(l);
    });
    if (!d.choices?.length) { if (teaching) el('b', '', `Answer: ${d.answer || 'waiting'}`, box); else { const i = input(box, 'Your answer, then press Enter', 'text', d.answer || ''); i.onkeydown = (e) => { if (e.key === 'Enter') send(i.value.slice(0, 100)); }; } }
    if (d.note) el('p', '', `Tutor note: ${d.note}`, box);
    if (d.correct) { el('b', '', `Correct answer: ${d.correct}`, box); rich(box, d.explanation); }
    (d.resources || []).forEach(r => link(box, r));
  }
  const watch = (id, box, teaching) => { const ref = SM.doc(SM.db, 'live', id); stops.push(SM.onSnapshot(ref, (s) => board(box, s.data(), ref, teaching), () => { box.textContent = 'The shared board is unavailable. Check the latest rules.'; })); };
  function workspaceStudent() { const c = card(body, 'Shared workspace'); watch(me, el('div', '', undefined, c), false); }
  function workspace(session) {
    frame('Teaching workspace'); btn(el('div', '', undefined, body), 'Back', home);
    const set = card(body, 'Share with');
    const group = session ? data.sessions.filter(s => s.groupId && s.groupId === session.groupId).map(s => s.studentId) : [];
    const who = checks(set, 'Students', data.students.map(s => [s.id, s.name || s.email]));
    who.forEach(c => { c.checked = session ? (group.length ? group : [session.studentId]).includes(c.value) : false; });
    const planned = data.questions.filter(q => session?.materials?.questions?.includes(q.id)), questions = planned.length ? planned : data.questions;
    const which = choose(set, 'Question', questions.map((q, n) => [n, `${n + 1}. ${q.domain}: ${String(q.prompt).replace(/<[^>]*>/g, ' ').slice(0, 50)}`]));
    const text = input(set, 'Tutor note or working', 'area'), status = note(set), views = el('div', 'sm-two', undefined, body);
    const send = (value, merge) => { const ids = picked(who); if (!ids.length || !questions.length) { status.textContent = 'Choose a student and publish a question first.'; return; } return act(status, async () => { for (const id of ids) await put(['live', id], { tutorId: me, ...value }, merge); }); };
    const share = () => { const q = questions[Number(which.value)]; return send({ questionId: q.id, position: `Question ${Number(which.value) + 1} of ${questions.length}`, passage: q.passage || '', prompt: q.prompt, choices: q.choices || [], answer: '', note: text.value, correct: '', explanation: '', resources: data.resources.filter(r => session?.materials?.resources?.includes(r.id)).map(r => ({ title: r.title, url: r.url })) }, false); };
    const move = (step) => { const n = Number(which.value) + step; if (n >= 0 && n < questions.length) { which.value = n; share(); } };
    btn(set, 'Previous', () => move(-1)); btn(set, 'Show question', share, true); btn(set, 'Next', () => move(1));
    btn(set, 'Send note', () => send({ note: text.value }, true));
    btn(set, 'Share explanation', () => act(status, async () => {}, async () => {
      const q = questions[Number(which.value)], k = await one('answerKeys', q.id);
      for (const id of picked(who)) { if ((await one('live', id))?.questionId === q.id) await put(['live', id], { tutorId: me, correct: k.answer, explanation: k.explanation || '' }); }
      status.textContent = 'Explanation shared';
    }));
    const follow = () => { stop(); views.replaceChildren(); picked(who).forEach(id => watch(id, el('div', '', undefined, card(views, nameOf(id))), true)); };
    who.forEach(c => { c.onchange = follow; }); follow();
  }
  addEventListener('keydown', e => { if (document.getElementById('smClass')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMClassroom = { open, close, reset() { turn++; close(); data = null; me = ''; } };
})();
