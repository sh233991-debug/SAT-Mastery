// Vocabulary Mastery over the existing VOCAB_DATA and appState (srs, answers, masteredIds). Extras live in goals/{uid}.vocab.
(() => {
  const LEVELS = ['New', 'Learning', 'Familiar', 'Mastered', 'Needs review'];
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const btn = (parent, text, fn, main) => { const b = el('button', main ? 'sm-btn sm-main' : 'sm-btn', text, parent); b.type = 'button'; b.onclick = fn; return b; };
  const card = (parent, title) => { const c = el('section', 'sm-card', undefined, parent); if (title) el('h3', '', title, c); return c; };
  const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);
  let me = '', data = {}, body, turn = 0;

  // The level comes from real responses; a word marked mastered earlier stays mastered until it is missed
  function level(w, now = Date.now()) {
    const s = appState.srs?.[w.id], a = appState.answers?.[w.id], mastered = (appState.masteredIds || []).includes(w.id);
    if (s) return s.b === 0 || s.d <= now ? 'Needs review' : mastered || s.b >= 4 ? 'Mastered' : s.b >= 2 ? 'Familiar' : 'Learning';
    if (a !== undefined && a !== w.correctIndex) return 'Needs review';
    return mastered ? 'Mastered' : a !== undefined ? 'Learning' : 'New';
  }
  // Due and missed words first, then words still being learned, then up to five new ones
  function daily() {
    const of = (name) => shuffle(VOCAB_DATA.filter(w => level(w) === name));
    const review = [...of('Needs review'), ...of('Learning')].slice(0, 15);
    return [...review, ...of('New').slice(0, Math.max(5, 20 - review.length))].slice(0, 20);
  }

  const close = () => document.getElementById('smVocab')?.remove();
  function frame(title) {
    if (!document.getElementById('smVocab')) {
      const root = el('div', '', undefined, document.body); root.id = 'smVocab'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Vocabulary mastery');
      const head = el('header', '', undefined, root); el('strong', '', '', head).id = 'vcTitle'; btn(head, 'Close', close);
      body = el('main', '', undefined, root);
    }
    document.getElementById('vcTitle').textContent = title; body.replaceChildren();
  }
  // Writes only the changed entry, so other saved items are never replaced
  const save = (patch) => SM.setDoc(SM.doc(SM.db, 'goals', me), { vocab: patch }, { merge: true });
  async function mark(group, id, value, button) {
    try { await save({ [group]: { [id]: value } }); (data[group] ||= {})[id] = value; return true; }
    catch (e) { if (button) button.textContent = 'Not saved'; return false; }
  }

  async function open(preset = {}) {
    if (!SM.uid()) return;
    me = SM.uid(); const mine = ++turn; frame('Vocabulary mastery'); el('p', '', 'Loading…', body);
    try { data = (await SM.getDoc(SM.doc(SM.db, 'goals', me))).data()?.vocab || {}; }
    catch (e) { if (mine !== turn) return; frame('Vocabulary mastery'); el('p', '', 'Could not load your notebook. Check your connection.', body); btn(body, 'Try again', () => open(preset)); return; }
    if (mine !== turn || SM.uid() !== me || !document.getElementById('smVocab')) return;
    if (preset.ids) return review(VOCAB_DATA.filter(w => preset.ids.includes(w.id)), 'Assigned review');
    if (preset.daily) return review(daily(), 'Daily review');
    home();
  }

  function home() {
    frame('Vocabulary mastery');
    const top = card(body, 'Today');
    btn(top, 'Start daily review', () => review(daily(), 'Daily review'), true);
    btn(top, 'Words in context', () => review(shuffle(VOCAB_DATA).slice(0, 10), 'Words in context', 'context'));
    btn(top, 'My notebook', () => notebook());
    const levels = VOCAB_DATA.map(w => level(w)), dist = card(body, 'Mastery levels');
    LEVELS.forEach(name => {
      const n = levels.filter(x => x === name).length, row = el('div', 'sm-row', `${name}: ${n}`, dist);
      btn(row, 'View', () => words(name, VOCAB_DATA.filter(w => level(w) === name)));
      el('i', '', undefined, el('div', 'sm-bar', undefined, dist)).style.width = 100 * n / VOCAB_DATA.length + '%';
    });
    const stats = el('div', 'sm-grid', undefined, body), log = Object.entries(data.log || {}).sort().reverse();
    const total = log.reduce((a, [, d]) => a + (d.total || 0), 0), right = log.reduce((a, [, d]) => a + (d.right || 0), 0);
    [['Total words', VOCAB_DATA.length], ['Words learned (Familiar or Mastered)', levels.filter(x => x === 'Familiar' || x === 'Mastered').length],
      ['Need review', levels.filter(x => x === 'Needs review').length], ['Review accuracy', total ? Math.round(100 * right / total) + '%' : 'No data']
    ].forEach(([label, value]) => { const c = card(stats); el('div', 'sm-dim', label, c); el('div', 'sm-big', String(value), c); });
    const recent = card(body, 'Recent activity');
    log.slice(0, 7).forEach(([day, d]) => el('div', 'sm-row', `${day}: ${d.right || 0} of ${d.total || 0} correct`, recent));
    if (!log.length) el('p', 'sm-dim', 'No reviews yet.', recent);
  }

  function review(list, title, only) {
    if (!list.length) { frame(title); el('p', '', 'No words to review right now.', body); btn(body, 'Back', home); return; }
    let i = 0, score = 0;
    const show = () => {
      const w = list[i], context = only === 'context' || i % 2 === 0;
      frame(title); btn(el('div', '', undefined, body), 'Back', home);
      el('div', 'sm-dim', `Word ${i + 1} of ${list.length}`, body);
      const c = card(body);
      el('p', '', context ? w.passage : `What does “${w.word}” mean?`, c);
      const choices = context ? w.options.map((text, n) => ({ text, ok: n === w.correctIndex, word: VOCAB_DATA.find(x => x.word.toLowerCase() === text.toLowerCase()) }))
        : shuffle([w, ...shuffle(VOCAB_DATA.filter(x => x.id !== w.id)).slice(0, 3)]).map(x => ({ text: x.meaning, ok: x.id === w.id, word: x }));
      let answered = false;
      choices.forEach((choice, n) => {
        const b = el('button', 'dg-choice', `${'ABCD'[n]}. ${choice.text}`, c);
        b.onclick = () => {
          if (answered) return; answered = true;
          if (choice.ok) score++;
          b.setAttribute('aria-pressed', 'true');
          srsGrade(w.id, choice.ok);
          if (choice.ok && appState.srs[w.id].b >= 4 && !appState.masteredIds.includes(w.id)) appState.masteredIds.push(w.id);
          saveState();
          if (context) window.recordVocab?.(w, n);
          const day = new Date().toLocaleDateString('en-CA'), now = Date.now();
          save({ log: { [day]: { total: SM.increment(1), right: SM.increment(choice.ok ? 1 : 0) } }, seen: { [w.id]: { t: now, ok: choice.ok } } }).catch(() => el('p', '', 'Your review log was not saved.', c));
          el('h3', '', choice.ok ? '✓ Correct' : '✗ Incorrect', c);
          el('p', '', `${w.word}: ${w.meaning} Synonyms: ${w.synonyms}. Antonyms: ${w.antonyms}. Word parts: ${w.wordParts}`, c);
          choices.filter(x => !x.ok).forEach(x => el('p', 'sm-dim', x.word ? `Not “${x.word.word}”: it means ${x.word.meaning}` : `Not “${x.text}”: it is not one of your listed words, so no definition is stored.`, c));
          const saveWord = btn(c, data.saved?.[w.id] ? 'Saved to notebook' : 'Save to notebook', async () => { if (await mark('saved', w.id, true, saveWord)) saveWord.textContent = 'Saved to notebook'; });
          btn(c, i === list.length - 1 ? 'Finish' : 'Next word', () => { if (++i < list.length) return show(); frame(title); const done = card(body, 'Review finished'); el('p', '', `${score} of ${list.length} correct`, done); btn(done, 'Back', home, true); }, true);
        };
      });
    };
    show();
  }

  function words(title, list) {
    frame(title); btn(el('div', '', undefined, body), 'Back', home);
    const search = el('input', '', undefined, el('label', '', 'Search words', body)), box = el('div', '', undefined, body);
    box.style.display = 'grid'; box.style.gap = '10px';
    const draw = () => {
      box.replaceChildren();
      const found = list.filter(w => w.word.toLowerCase().includes(search.value.trim().toLowerCase()));
      found.slice(0, 40).forEach(w => entry(box, w));
      if (found.length > 40) el('p', 'sm-dim', `Showing 40 of ${found.length}. Search to narrow the list.`, box);
      if (!found.length) el('p', 'sm-dim', 'No words here.', box);
    };
    search.oninput = draw; draw();
  }
  function entry(parent, w) {
    const d = el('details', 'sm-card', undefined, parent); el('summary', '', `${w.word} · ${level(w)}${data.hard?.[w.id] ? ' · Difficult' : ''}`, d);
    d.ontoggle = () => {
      if (!d.open || d.childElementCount > 1) return;
      [w.meaning, `Synonyms: ${w.synonyms}`, `Antonyms: ${w.antonyms}`, `Word parts: ${w.wordParts}`, w.hook].forEach(t => el('p', '', t, d));
      const note = el('textarea', '', undefined, el('label', '', 'My note', d)); note.maxLength = 500; note.value = data.notes?.[w.id] || '';
      const keep = btn(d, 'Save note', async () => { if (await mark('notes', w.id, note.value, keep)) { keep.textContent = 'Note saved'; await mark('saved', w.id, true); } });
      const saved = btn(d, data.saved?.[w.id] ? 'Remove from notebook' : 'Save word', async () => { if (await mark('saved', w.id, !data.saved?.[w.id], saved)) saved.textContent = data.saved[w.id] ? 'Remove from notebook' : 'Save word'; });
      const hard = btn(d, data.hard?.[w.id] ? 'Unmark difficult' : 'Mark difficult', async () => { if (await mark('hard', w.id, !data.hard?.[w.id], hard)) hard.textContent = data.hard[w.id] ? 'Unmark difficult' : 'Mark difficult'; });
      const name = el('input', '', undefined, el('label', '', 'Add to collection (type a name)', d)); name.maxLength = 40;
      const add = btn(d, 'Add to collection', async () => {
        const key = name.value.trim().replace(/[.~*/\[\]]/g, ' ');
        if (!key) return;
        try { await save({ collections: { [key]: { [w.id]: true } } }); ((data.collections ||= {})[key] ||= {})[w.id] = true; add.textContent = `Added to ${key}`; } catch (e) { add.textContent = 'Not saved'; }
      });
    };
  }
  const inSet = (set) => VOCAB_DATA.filter(w => set?.[w.id]);
  function exportCsv(name, list) {
    const cell = (v) => { let t = String(v ?? ''); if (/^[=+@-]/.test(t)) t = ' ' + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = [['word', 'meaning', 'synonyms', 'antonyms', 'word parts', 'my note'], ...list.map(w => [w.word, w.meaning, w.synonyms, w.antonyms, w.wordParts, data.notes?.[w.id]])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${name}.csv`; a.click();
  }
  function notebook() {
    frame('My notebook'); btn(el('div', '', undefined, body), 'Back', home);
    const sets = [['Saved words', inSet(data.saved)], ['Difficult words', inSet(data.hard)], ...Object.entries(data.collections || {}).map(([n, s]) => [n, inSet(s)])];
    sets.forEach(([name, list]) => {
      const c = card(body, `${name} (${list.length})`);
      if (!list.length) return el('p', 'sm-dim', 'Empty. Use View on the home screen to add words.', c);
      btn(c, 'Review', () => review(list, name), true); btn(c, 'Open words', () => words(name, list)); btn(c, 'Export CSV', () => exportCsv(name, list));
    });
    btn(body, 'Browse all words to add', () => words('All words', VOCAB_DATA));
  }
  addEventListener('keydown', e => { if (document.getElementById('smVocab')) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);
  window.SMVocab = { open, close, level, daily, reset() { turn++; close(); data = {}; me = ''; } };
})();
