(() => {
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const local = () => {
    const out = { favs: read('mw:favs', []), lists: read('mw:lists', { lists: [] }).lists };
    const ratings = read('mw:ratings', null);
    if (ratings && Object.keys(ratings).length) out.ratings = ratings;
    const guitar = read('mw:guitar', null);
    if (guitar) out.guitar = guitar;
    return out;
  };
  const hasContent = (data) => data.favs.length || data.lists.some((l) => l.items.length) || Object.keys(data.ratings || {}).length || data.guitar?.practiceHistory?.length || data.guitar?.favSongs?.length;
  const api = (url, method = 'GET', body) => fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });

  let user = null;
  let version = 0;
  let synced = '';
  let busy = false;
  let syncStatus = navigator.onLine === false ? 'Offline — saved locally' : '';
  let retryTimer = 0;

  const setSyncStatus = (status) => {
    syncStatus = status;
    paint();
  };

  function apply(data) {
    write('mw:favs', Array.isArray(data.favs) ? data.favs : []);
    const lists = Array.isArray(data.lists) ? data.lists : [];
    write('mw:lists', { open: Math.min(read('mw:lists', {}).open || 0, Math.max(lists.length - 1, 0)), lists });
    if (data.ratings && typeof data.ratings === 'object') write('mw:ratings', data.ratings);
    else localStorage.removeItem('mw:ratings');
    if (data.guitar) write('mw:guitar', data.guitar);
    else localStorage.removeItem('mw:guitar');
    dispatchEvent(new Event('mw:library'));
  }

  const base = () => JSON.parse(synced || '{"favs":[],"lists":[]}');

  function mark(data) {
    synced = JSON.stringify(data);
    write('mw:sync', { user, version, synced });
  }

  async function push(retry = 0) {
    if (busy || !user || JSON.stringify(local()) === synced) return;
    if (navigator.onLine === false) {
      setSyncStatus('Offline — saved locally');
      return;
    }
    busy = true;
    syncStatus = 'Syncing…';
    try {
      const sent = local();
      const res = await api('/api/me/library', 'PUT', { data: sent, version });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data) {
        version = body.version;
        mark(body.data);
        syncStatus = 'Synced';
      } else if (res.status === 409 && body?.data) {
        version = body.version;
        const merged = mwMerge(base(), local(), body.data);
        synced = JSON.stringify(body.data);
        apply(merged);
        syncStatus = 'Merged remote changes';
        if (retry < 2) {
          busy = false;
          return push(retry + 1);
        }
      } else if (res.status === 401) {
        user = null;
        syncStatus = '';
        paint();
      } else {
        syncStatus = 'Pending sync';
        if (retry < 2) {
          clearTimeout(retryTimer);
          retryTimer = setTimeout(() => push(retry + 1), 1500 * (retry + 1));
        }
      }
    } catch {
      syncStatus = 'Offline — saved locally';
    } finally {
      busy = false;
      paint();
    }
  }

  async function pull() {
    if (navigator.onLine === false) {
      setSyncStatus('Offline — saved locally');
      return;
    }
    const res = await api('/api/me/library').catch(() => null);
    if (!res?.ok) {
      if (res?.status === 401) user = null;
      setSyncStatus(res ? 'Could not verify sync' : 'Offline — saved locally');
      return;
    }
    const server = await res.json();
    const last = read('mw:sync', null);
    const mine = local();
    user = server.username;
    version = server.version;
    if (last && last.user !== user) {
      apply(server.data);
      mark(local());
    } else if (!last) {
      synced = JSON.stringify(server.data);
      apply(hasContent(mine) ? mwMerge({ favs: [], lists: [] }, mine, server.data) : server.data);
    } else {
      const dirty = JSON.stringify(mine) !== last.synced;
      synced = last.synced;
      if (last.version !== server.version) {
        apply(dirty ? mwMerge(base(), mine, server.data) : server.data);
        if (!dirty) mark(local());
      }
    }
    paint();
    return push();
  }

  async function signOut() {
    if (navigator.onLine !== false) await push();
    await api('/api/auth/logout', 'POST').catch(() => {});
    user = null;
    ['mw:favs', 'mw:lists', 'mw:recent', 'mw:ratings', 'mw:guitar', 'mw:sync'].forEach((k) => localStorage.removeItem(k));
    try { navigator.serviceWorker?.controller?.postMessage({ type: 'MW_CLEAR_AUDIO_CACHE' }); } catch {}
    location.reload();
  }

  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };
  const chip = (text, fn) => { const node = el('button', 'chip', text); node.type = 'button'; node.addEventListener('click', fn); return node; };

  const anchor = document.getElementById('listsWrap');
  const wrap = anchor && el('section', 'results-section');
  if (wrap) {
    wrap.id = 'accountWrap';
    anchor.before(wrap);
  }

  function form() {
    const node = el('form', 'mw-auth');
    const field = (name, type, hint) => {
      const input = el('input');
      Object.assign(input, { name, type, placeholder: hint, autocomplete: name === 'password' ? 'current-password' : name });
      input.setAttribute('aria-label', hint);
      node.append(input);
      return input;
    };
    field('username', 'text', 'Username').required = true;
    field('email', 'email', 'Email (new accounts)');
    field('password', 'password', 'Password, 8+ characters').required = true;
    const error = el('div', 'mw-auth-error');
    error.setAttribute('role', 'alert');
    const login = el('button', 'chip', 'Sign in');
    login.value = 'login';
    const register = el('button', 'chip', 'Create account');
    register.value = 'register';
    node.append(login, register, error);
    node.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api(`/api/auth/${e.submitter?.value || 'login'}`, 'POST', Object.fromEntries(new FormData(node))).catch(() => null);
      if (res?.ok) return pull();
      error.textContent = (await res?.json().catch(() => null))?.error || 'Could not reach the server';
    });
    return node;
  }

  function passwordForm() {
    const node = el('form', 'mw-auth');
    [['current', 'Current password', 'current-password'], ['next', 'New password, 8+ characters', 'new-password']].forEach(([name, hint, autocomplete]) => {
      const input = el('input');
      Object.assign(input, { name, type: 'password', placeholder: hint, autocomplete, required: true });
      input.setAttribute('aria-label', hint);
      node.append(input);
    });
    const message = el('div', 'mw-auth-error');
    message.setAttribute('role', 'alert');
    node.append(el('button', 'chip', 'Save password'), chip('Cancel', paint), message);
    node.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api('/api/me/password', 'PUT', Object.fromEntries(new FormData(node))).catch(() => null);
      if (res?.ok) { node.reset(); message.textContent = 'Password changed. Other devices are signed out.'; return; }
      message.textContent = (await res?.json().catch(() => null))?.error || 'Could not reach the server';
    });
    return node;
  }

  function paint() {
    if (!wrap) return;
    const title = el('div', 'results-title', 'Account');
    const row = el('div', 'mw-list-bar');
    if (user) row.append(el('span', 'mw-empty', `Signed in as ${user}. ${syncStatus || 'Favourites and playlists sync.'}`), chip('Change password', () => row.replaceWith(passwordForm())), chip('Sign out', signOut));
    else row.append(chip('Sign in to sync', () => row.replaceWith(form())));
    wrap.replaceChildren(title, row);
  }

  paint();
  if (read('mw:sync', null)?.user) pull();
  setInterval(() => { if (!document.hidden) push(); }, 3000);
  addEventListener('visibilitychange', () => { if (!document.hidden && user) pull(); });
  addEventListener('offline', () => setSyncStatus('Offline — saved locally'));
  addEventListener('online', () => {
    if (!user) return;
    setSyncStatus('Reconnecting…');
    pull().then(() => push());
  });
})();
