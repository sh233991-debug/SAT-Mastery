// Vocabulary Mastery over the existing 427-word list and its saved progress (appState). Word list is never changed.
(() => {
  const LEVELS = ['New', 'Learning', 'Familiar', 'Mastered', 'Needs review'];
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const byId = (ids) => VOCAB_DATA.filter(w => ids.includes(w.id));
  const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);
  let me = '', book = {}, history = [], body, turn = 0;

  function level(w, state = appState, now = Date.now()) {
    const s = state.srs?.[w.id], a = state.answers?.[w.id], marked = state.masteredIds?.includes(w.id);
    if (s) return s.b === 0 || s.d <= now ? 'Needs review' : marked || s.b >= 4 ? 'Mastered' : s.b >= 2 ? 'Familiar' : 'Learning';
    if (marked) return 'Mastered';
    return a === undefined ? 'New' : a === w.correctIndex ? 'Familiar' : 'Needs review';
  }
  // Up to 20: missed and due words first, then weak words, then new ones
  function daily() {
    const group = (name) => VOCAB_DATA.filter(w => level(w) === name);
    const picked = [...shuffle(group('Needs review')).slice(0, 10), ...shuffle(group('Learning')).slice(0, 5)];
    return picked.concat(group('New').slice(0, 20 - picked.length));
  }

  const close = () => document.getElementById('smVoc')?.remove();
  function frame(title) {
    if (!document.getElementById('smVoc')) {
      const root = el('div', '', undefined, document.body); root.id = 'smVoc'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Vocabulary mastery');
      const head = el('header', '', undefined, root); el('strong', '', '', head).id = 'voTitle'; btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    document.getElementById('voTitle').textContent = title; body.replaceChildren();
  }
  const save = async (patch, status) => {
    try { await SM.setDoc(SM.doc(SM.db, 'goals', me), { vocab: patch }, { merge: true }); if (status) status.textContent = 'Saved'; return true; }
    catch (e) { console.warn(e); if (status) status.textContent = 'Not saved. Check your connection.'; return false; }
  };

  async function open(preset = {}) {
    if (!SM.uid()) return;
    me = SM.uid(); const mine = ++turn; frame('Vocabulary Mastery'); el('p', '', 'Loading…', body);
    try {
      const [goal, rows] = await Promise.all([SM.getDoc(SM.doc(SM.db, 'goals', me)).then(s => s.data() || {}), SM.getDocs(SM.collection(SM.db, 'users', me, 'history')).then(s => s.docs.map(d => d.data()))]);
      if (mine !== turn || SM.uid() !== me || !document.getElementById('smVoc')) return;
      book = { saved: {}, hard: {}, notes: {}, sets: {}, ...goal.vocab }; history = rows.filter(r => r.domain === 'Vocabulary');
    } catch (e) { console.warn(e); if (mine !== turn) return; frame('Vocabulary Mastery'); el('p', '', 'Could not load. Check your connection.', body); btn(body, 'Try again', () => open(preset)); return; }
    if (preset.ids) quiz(byId(preset.ids), 'Assigned review'); else home();
  }

  function home() {
    frame('Vocabulary Mastery');
    const counts = Object.fromEntries(LEVELS.map(n => [n, VOCAB_DATA.filter(w => level(w) === n).length]));
    const stats = el('div', 'sm-grid', undefined, body), right = history.filter(h => h.correct).length;
    [['Words learned', VOCAB_DATA.length - counts.New], ['Needing review', counts['Needs review']], ['Review accuracy', history.length ? Math.round(100 * right / history.length) + '%' : 'No data']]
      .forEach(([label, v]) => { const c = card(stats); el('div', 'sm-dim', label, c); el('div', 'sm-big', String(v), c); });
    const today = card(body, 'Daily review'), words = daily();
    el('p', '', `${words.length} words: missed and due first, then weak and new words.`, today);
    btn(today, 'Start daily review', () => quiz(words, 'Daily review'), true);
    btn(today, 'Words in context (10 random)', () => quiz(shuffle(VOCAB_DATA).slice(0, 10), 'Words in context'));
    const dist = card(body, 'Mastery levels');
    LEVELS.forEach(n => {
      const row = el('div', 'sm-row', `${n}: ${counts[n]}`, dist); btn(row, 'View words', () => wordList(n, VOCAB_DATA.filter(w => level(w) === n)));
      el('i', '', undefined, el('div', 'sm-bar', undefined, dist)).style.width = 100 * counts[n] / VOCAB_DATA.length + '%';
    });
    el('p', 'sm-dim', 'Levels come from your quiz answers, spaced repetition and words you marked as mastered.', dist);
    const mine = card(body, 'My notebook');
    const marked = (map) => byId(VOCAB_DATA.filter(w => map[w.id]).map(w => w.id));
    [['Saved words', marked(book.saved)], ['Difficult words', marked(book.hard)], ...Object.entries(book.sets).filter(([, ids]) => ids.length).map(([n, ids]) => [n, byId(ids)])]
      .forEach(([name, list]) => btn(el('div', 'sm-row', `${name}: ${list.length}`, mine), 'Open', () => wordList(name, list)));
    btn(mine, 'Browse all words', () => wordList('All words', VOCAB_DATA), true);
    btn(mine, 'Export my notebook (CSV)', exportCsv);
    const recent = card(body, 'Recent activity');
    [...history].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)).slice(0, 8).forEach(h => {
      const w = VOCAB_DATA.find(x => 'vocab_' + x.id === h.qid);
      el('div', 'sm-row', `${h.at?.toDate?.().toLocaleDateString() || ''} ${w?.word || 'Vocabulary question'}: ${h.correct ? 'correct' : 'incorrect'}`, recent);
    });
    if (!history.length) el('p', 'sm-dim', 'No answers yet.', recent);
  }

  function wordList(title, list, limit = 40) {
    frame(title); btn(el('div', '', undefined, body), 'Back', home);
    const search = el('input', '', undefined, el('label', '', 'Search', body)), box = el('div', '', undefined, body);
    box.style.display = 'grid'; box.style.gap = '10px';
    if (list.length) btn(body, 'Review these words', () => quiz(shuffle(list).slice(0, 20), title), true);
    function fill() {
      box.replaceChildren();
      const found = list.filter(w => w.word.toLowerCase().includes(search.value.trim().toLowerCase()));
      found.slice(0, limit).forEach(w => wordCard(box, w));
      el('p', 'sm-dim', `${found.length} words${found.length > limit ? `, first ${limit} shown` : ''}`, box);
      if (found.length > limit) btn(box, 'Show more', () => { limit += 40; fill(); });
    }
    search.oninput = fill; fill();
  }
  function wordCard(parent, w) {
    const d = el('details', 'sm-card', undefined, parent); el('summary', '', `${w.word} · ${level(w)}`, d);
    d.ontoggle = () => {
      if (!d.open || d.childElementCount > 1) return;
      [['Definition', w.meaning], ['Synonyms', w.synonyms], ['Antonyms', w.antonyms], ['Word parts', w.wordParts], ['Memory hook', w.hook]].forEach(([k, v]) => el('p', '', `${k}: ${v}`, d));
      const status = el('p', 'sm-dim', '', d); status.setAttribute('role', 'status');
      const toggle = (key, on, off) => { const b = btn(d, book[key][w.id] ? off : on, async () => { const v = !book[key][w.id]; if (await save({ [key]: { [w.id]: v } }, status)) { book[key][w.id] = v; b.textContent = v ? off : on; } }); };
      toggle('saved', 'Save word', 'Remove from saved'); toggle('hard', 'Mark difficult', 'Not difficult');
      const note = el('textarea', '', undefined, el('label', '', 'My note', d)); note.value = book.notes[w.id] || ''; note.maxLength = 500;
      btn(d, 'Save note', async () => { if (await save({ notes: { [w.id]: note.value } }, status)) book.notes[w.id] = note.value; });
      const name = el('input', '', undefined, el('label', '', 'Add to a collection (type its name)', d)); name.maxLength = 40;
      btn(d, 'Add', async () => { const n = name.value.trim(); if (!n) return; const ids = [...new Set([...(book.sets[n] || []), w.id])]; if (await save({ sets: { [n]: ids } }, status)) book.sets[n] = ids; });
      Object.entries(book.sets).filter(([, ids]) => ids.includes(w.id)).forEach(([n, ids]) => btn(d, `Remove from ${n}`, async (e) => { const next = ids.filter(i => i !== w.id); if (await save({ sets: { [n]: next } }, status)) { book.sets[n] = next; e.target.remove(); } }));
    };
  }

  function quiz(words, title, at = 0, score = 0) {
    frame(title); btn(el('div', '', undefined, body), 'Back', home);
    const w = words[at];
    if (!w) { const c = card(body, 'Finished'); el('p', 'sm-big', words.length ? `${score} of ${words.length} correct` : 'Nothing to review right now.', c); return; }
    const c = card(body, `Question ${at + 1} of ${words.length}`);
    el('p', '', w.passage, c); el('p', 'sm-dim', 'Which word best completes the text?', c);
    let answered = false;
    const choices = w.options.map((option, n) => {
      const b = el('button', 'dg-choice', `${'ABCD'[n]}. ${option}`, c);
      b.onclick = () => {
        if (answered) return; answered = true;
        const right = n === w.correctIndex;
        srsGrade(w.id, right); saveState(); window.recordVocab?.(w, n);
        choices[w.correctIndex].textContent += '  ✓ Correct'; if (!right) b.textContent += '  ✗ Your answer';
        const why = card(body, right ? 'Correct' : 'Not quite');
        el('p', '', `${w.word}: ${w.meaning} ${w.hook}`, why);
        el('h3', '', 'The other choices', why);
        w.options.forEach((o, i) => { if (i === w.correctIndex) return; const other = VOCAB_DATA.find(x => x.word.toLowerCase() === o.toLowerCase()); el('p', '', other ? `${o} means: ${other.meaning} That does not fit this sentence.` : `${o} does not fit this sentence.`, why); });
        wordCard(why, w);
        btn(body, at + 1 < words.length ? 'Next' : 'See score', () => quiz(words, title, at + 1, score + (right ? 1 : 0)), true);
      };
      return b;
    });
  }

  function exportCsv() {
    const ids = new Set([...Object.keys(book.saved).filter(k => book.saved[k]), ...Object.keys(book.hard).filter(k => book.hard[k]), ...Object.keys(book.notes).filter(k => book.notes[k]), ...Object.values(book.sets).flat()].map(Number));
    const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = ' ' + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = [['word', 'definition', 'synonyms', 'antonyms', 'word parts', 'difficult', 'collections', 'my note'],
      ...byId([...ids]).map(w => [w.word, w.meaning, w.synonyms, w.antonyms, w.wordParts, book.hard[w.id] ? 'yes' : '', Object.entries(book.sets).filter(([, l]) => l.includes(w.id)).map(([n]) => n).join('; '), book.notes[w.id]])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'my-vocabulary.csv'; a.click();
  }
  addEventListener('keydown', e => { if (document.getElementById('smVoc')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMVocab = { open, close, level, reset() { turn++; close(); book = {}; history = []; me = ''; } };
})();
