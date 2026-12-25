(() => {
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const local = () => {
    const out = { favs: read('mw:favs', []), lists: read('mw:lists', { lists: [] }).lists };
    const guitar = read('mw:guitar', null);
    if (guitar) out.guitar = guitar;
    return out;
  };
  const hasContent = (data) => data.favs.length || data.lists.some((l) => l.items.length) || data.guitar?.practiceHistory?.length || data.guitar?.favSongs?.length;
  const api = (url, method = 'GET', body) => fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });

  let user = null;
  let version = 0;
  let synced = '';
  let busy = false;

  function apply(data) {
    write('mw:favs', data.favs);
    write('mw:lists', { open: Math.min(read('mw:lists', {}).open || 0, Math.max(data.lists.length - 1, 0)), lists: data.lists });
    if (data.guitar) write('mw:guitar', data.guitar);
    dispatchEvent(new Event('mw:library'));
  }

  const base = () => JSON.parse(synced || '{"favs":[],"lists":[]}');

  function mark(data) {
    synced = JSON.stringify(data);
    write('mw:sync', { user, version, synced });
  }

  async function push() {
    if (busy || !user || JSON.stringify(local()) === synced) return;
    busy = true;
    try {
      const sent = local();
      const res = await api('/api/me/library', 'PUT', { data: sent, version });
      const body = await res.json();
      if (res.ok) {
        version = body.version;
        mark(sent);
      } else if (res.status === 409) {
        version = body.version;
        apply(mwMerge(base(), local(), body.data));
      } else if (res.status === 401) {
        user = null;
        paint();
      }
    } catch {} finally {
      busy = false;
    }
  }

  async function pull() {
    const res = await api('/api/me/library').catch(() => null);
    if (!res?.ok) { user = null; return paint(); }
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
    await push();
    await api('/api/auth/logout', 'POST').catch(() => {});
    user = null;
    ['mw:favs', 'mw:lists', 'mw:recent', 'mw:sync'].forEach((k) => localStorage.removeItem(k));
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
    if (user) row.append(el('span', 'mw-empty', `Signed in as ${user}. Favourites and playlists sync.`), chip('Change password', () => row.replaceWith(passwordForm())), chip('Sign out', signOut));
    else row.append(chip('Sign in to sync', () => row.replaceWith(form())));
    wrap.replaceChildren(title, row);
  }

  paint();
  pull();
  setInterval(() => { if (!document.hidden) push(); }, 3000);
  addEventListener('visibilitychange', () => { if (!document.hidden && user) pull(); });
})();
