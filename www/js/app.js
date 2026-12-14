(function () {
  'use strict';
  const COLORS = ['default', 'sand', 'mint', 'sky', 'rose', 'lilac'];
  const $ = (id) => document.getElementById(id);
  const screens = { list: $('screen-list'), editor: $('screen-editor'), settings: $('screen-settings') };

  let notes = [];
  let current = null;      // note being edited
  let dirty = false;
  let saveTimer = null;
  let view = 'list';
  let pendingDelete = null;

  /* ---------- helpers ---------- */
  function show(name) {
    view = name;
    for (const k in screens) screens[k].classList.toggle('active', k === name);
  }
  function fmt(ts) {
    return new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }
  function persist() { return Store.saveNotes(notes); }

  /* ---------- list ---------- */
  function render() {
    const q = $('search').value.trim().toLowerCase();
    const list = notes
      .filter((n) => !q || (n.title + ' ' + n.body).toLowerCase().includes(q))
      .sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));

    const grid = $('notes');
    grid.textContent = '';
    list.forEach((n) => {
      const card = document.createElement('button');
      card.className = 'card'; card.dataset.color = n.color || 'default';
      const h = document.createElement('h3'); h.textContent = n.title || 'Untitled';
      const p = document.createElement('p'); p.textContent = n.body || '';
      const d = document.createElement('span'); d.className = 'date'; d.textContent = fmt(n.updated);
      card.append(h, p, d);
      if (n.pinned) { const pin = document.createElement('span'); pin.className = 'pin'; pin.textContent = '📌'; card.append(pin); }
      card.addEventListener('click', () => openEditor(n));
      grid.append(card);
    });

    const none = list.length === 0;
    $('empty').classList.toggle('hidden', !none);
    grid.classList.toggle('hidden', none);
    if (none) {
      const searching = notes.length > 0;
      $('empty-title').textContent = searching ? 'No matching notes' : 'Your notes will live here';
      $('empty-text').textContent = searching ? 'Try a different word.' : 'Everything stays on this phone. No account, no internet.';
      $('btn-first').classList.toggle('hidden', searching);
    }
  }

  /* ---------- editor ---------- */
  function openEditor(note) {
    current = note || { id: newId(), title: '', body: '', color: 'default', pinned: false, created: Date.now(), updated: Date.now() };
    dirty = false;
    $('title').value = current.title;
    $('body').value = current.body;
    $('meta').textContent = 'Created ' + fmt(current.created);
    $('save-state').textContent = '';
    $('color-row').classList.add('hidden');
    applyEditorLook();
    show('editor');
    if (!note) setTimeout(() => $('title').focus(), 250);
  }
  function applyEditorLook() {
    screens.editor.dataset.color = current.color;
    $('btn-pin').classList.toggle('on', current.pinned);
    document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('sel', s.dataset.c === current.color));
  }
  async function saveCurrent() {
    clearTimeout(saveTimer);
    if (!current || !dirty) return;
    current.title = $('title').value;
    current.body = $('body').value;
    const exists = notes.includes(current);
    const empty = !current.title.trim() && !current.body.trim();
    if (!exists && empty) { dirty = false; return; }
    current.updated = Date.now();
    if (!exists) notes.push(current);
    dirty = false;
    await persist();
    $('save-state').textContent = '✓ Saved';
  }
  function onInput() {
    dirty = true;
    $('save-state').textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCurrent, 500);
  }
  async function closeEditor() {
    await saveCurrent();
    if (current && notes.includes(current) && !current.title.trim() && !current.body.trim()) {
      notes = notes.filter((n) => n !== current); await persist();
    }
    current = null;
    render();
    show('list');
  }

  /* ---------- delete dialog ---------- */
  function askDelete() { pendingDelete = current; $('dialog').classList.remove('hidden'); }
  function hideDialog() { $('dialog').classList.add('hidden'); pendingDelete = null; }
  async function confirmDelete() {
    const target = pendingDelete;
    hideDialog();
    if (!target) return;
    clearTimeout(saveTimer); dirty = false;
    notes = notes.filter((n) => n.id !== target.id);
    await persist();
    current = null;
    render(); show('list');
    toast('Note deleted');
  }

  /* ---------- back button ---------- */
  function handleBack() {
    if (!$('dialog').classList.contains('hidden')) return hideDialog();
    if (view === 'editor') return closeEditor();
    if (view === 'settings') return show('list');
    if ($('search').value) { $('search').value = ''; render(); return; }
    const c = window.Capacitor;
    const A = c && c.Plugins && c.Plugins.App;
    if (A && A.exitApp) A.exitApp();
  }

  /* ---------- theme ---------- */
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
    document.querySelectorAll('#theme-seg button').forEach((b) => b.classList.toggle('sel', b.dataset.theme === t));
  }

  /* ---------- start ---------- */
  async function init() {
    // colour swatches
    const row = $('color-row');
    COLORS.forEach((c) => {
      const s = document.createElement('button');
      s.className = 'swatch'; s.dataset.c = c; s.setAttribute('aria-label', c + ' colour');
      s.addEventListener('click', () => { current.color = c; dirty = true; applyEditorLook(); saveCurrent(); });
      row.append(s);
    });

    $('fab').addEventListener('click', () => openEditor(null));
    $('btn-first').addEventListener('click', () => openEditor(null));
    $('search').addEventListener('input', render);
    $('btn-settings').addEventListener('click', () => show('settings'));
    $('btn-settings-back').addEventListener('click', () => show('list'));
    $('btn-back').addEventListener('click', closeEditor);
    $('title').addEventListener('input', onInput);
    $('body').addEventListener('input', onInput);
    $('btn-pin').addEventListener('click', () => { current.pinned = !current.pinned; dirty = true; applyEditorLook(); saveCurrent(); toast(current.pinned ? 'Pinned' : 'Unpinned'); });
    $('btn-color').addEventListener('click', () => $('color-row').classList.toggle('hidden'));
    $('btn-delete').addEventListener('click', askDelete);
    $('dlg-cancel').addEventListener('click', hideDialog);
    $('dlg-ok').addEventListener('click', confirmDelete);
    document.querySelectorAll('#theme-seg button').forEach((b) =>
      b.addEventListener('click', () => { applyTheme(b.dataset.theme); Store.saveTheme(b.dataset.theme); }));

    // save when the app goes to the background
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveCurrent(); });
    window.addEventListener('pagehide', saveCurrent);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') handleBack(); }); // browser testing

    const c = window.Capacitor;
    if (c && c.Plugins && c.Plugins.App) c.Plugins.App.addListener('backButton', handleBack);

    notes = (await Store.loadNotes()).map((n) => Object.assign({ color: 'default', pinned: false }, n));
    applyTheme(await Store.loadTheme());
    render();
  }
  init();
})();
    
