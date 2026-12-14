/* Saves notes on the phone.
   Step 1: save instantly in the app's own storage (localStorage).
   Step 2: also save a copy with Capacitor Preferences (backup), but never wait for it forever. */
const Store = (function () {
  const NOTES_KEY = 'siwaak_notes_v1';
  const THEME_KEY = 'siwaak_theme_v1';

  function plugin() {
    const c = window.Capacitor;
    return c && c.Plugins && c.Plugins.Preferences ? c.Plugins.Preferences : null;
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      const t = setTimeout(function () { reject(new Error('timeout')); }, ms);
      promise.then(
        function (v) { clearTimeout(t); resolve(v); },
        function (e) { clearTimeout(t); reject(e); }
      );
    });
  }

  function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }

  async function read(key) {
    const local = lsGet(key);
    if (local !== null) return local;
    const p = plugin();
    if (p) {
      try {
        const r = await withTimeout(p.get({ key: key }), 2000);
        if (r && r.value !== undefined && r.value !== null) {
          lsSet(key, r.value);
          return r.value;
        }
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function write(key, value) {
    const ok = lsSet(key, value);              // instant and reliable
    const p = plugin();
    if (p) {                                   // backup copy, never blocks the app
      try { withTimeout(p.set({ key: key, value: value }), 3000).catch(function () {}); } catch (e) { /* ignore */ }
    }
    return Promise.resolve(ok);
  }

  return {
    async loadNotes() {
      const raw = await read(NOTES_KEY);
      if (!raw) return [];
      try {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      } catch (e) { return []; }
    },
    saveNotes(notes) { return write(NOTES_KEY, JSON.stringify(notes)); },
    async loadTheme() { return (await read(THEME_KEY)) || 'system'; },
    saveTheme(t) { return write(THEME_KEY, t); }
  };
})();
