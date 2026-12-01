/* MERCY accounts: sign in so your level is saved online and follows you to every phone and computer.
   Uses Netlify Identity, the free login service of the website host (switched on in the Netlify dashboard).
   Your level is kept in your account's profile, next to your name. */
(function (root) {
  'use strict';
  const BASE = '/.netlify/identity', KEY = 'mercy-auth';
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    set(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { } }
  };
  let tok = store.get(), user = null, settings, settingsAt = 0;
  const why = (j, fallback) => (j && (j.error_description || j.msg || j.message || j.error)) || fallback;
  async function call(path, opts) {
    let res;
    try { res = await fetch(BASE + path, opts); } catch (e) { throw new Error("Couldn't reach the server. Check your internet."); }
    let j = null; try { j = await res.json(); } catch (e) { }
    if (!res.ok) { const err = new Error(why(j, 'Something went wrong (' + res.status + ').')); err.status = res.status; throw err; }
    return j;
  }
  const json = (method, body, auth) => ({ method, headers: Object.assign({ 'Content-Type': 'application/json' }, auth ? { Authorization: 'Bearer ' + auth } : {}), body: body ? JSON.stringify(body) : undefined });
  function keep(t) {
    if (!t || !t.access_token) throw new Error('Sign-in failed. Try again.');
    tok = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + ((+t.expires_in || 3600) - 60) * 1000 };
    store.set(tok);
  }
  async function token() { // a fresh access token, refreshing it when it's about to run out
    if (!tok) return null;
    if (Date.now() < tok.expires_at) return tok.access_token;
    try {
      keep(await call('/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(tok.refresh_token) }));
      return tok.access_token;
    } catch (e) { if (e.status === 400 || e.status === 401) { tok = null; user = null; store.set(null); } throw e; }
  }
  const A = {
    // Is the login service switched on for this website? (null = not switched on, or offline)
    async available() {
      if (settings !== undefined && Date.now() - settingsAt < 60000) return settings;
      try { settings = await call('/settings', { method: 'GET' }); } catch (e) { settings = null; }
      settingsAt = Date.now();
      return settings;
    },
    google: () => !!(settings && settings.external && settings.external.google),
    user: () => user,
    signedIn: () => !!(tok && user),
    async load() { // who is signed in on this device (null if nobody)
      if (!tok) return null;
      try { user = await call('/user', json('GET', null, await token())); }
      catch (e) { if (e.status === 401 || e.status === 400 || e.status === 404) { tok = null; user = null; store.set(null); } }
      return user;
    },
    async signUp(email, password, name) {
      const u = await call('/signup', json('POST', { email, password, data: { full_name: name } }));
      if (u && u.confirmed_at) { await A.signIn(email, password); return 'in'; }
      return 'check-email';
    },
    async signIn(email, password) {
      keep(await call('/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=password&username=' + encodeURIComponent(email) + '&password=' + encodeURIComponent(password) }));
      return A.load();
    },
    signInWithGoogle() { location.href = BASE + '/authorize?provider=google'; },
    async forgot(email) { await call('/recover', json('POST', { email })); },
    async setPassword(password) { user = await call('/user', json('PUT', { password }, await token())); return user; },
    async save(data) { // merge these fields into the profile: { full_name, mercy: {...} }
      if (!tok) throw new Error('Not signed in.');
      user = await call('/user', json('PUT', { data }, await token()));
      return user;
    },
    async signOut() {
      const t = tok && tok.access_token; tok = null; user = null; store.set(null);
      if (t) { try { await fetch(BASE + '/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }); } catch (e) { } }
    },
    // Links from emails and from Google come back to the website with details after the #. -> what happened, or null
    async fromLink() {
      const h = location.hash.replace(/^#\/?/, '');
      if (!/(^|&)(access_token|confirmation_token|recovery_token|error)=/.test(h)) return null;
      const q = new URLSearchParams(h);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
      if (q.get('error')) return { error: (q.get('error_description') || q.get('error')).replace(/\+/g, ' ') };
      try {
        if (q.get('access_token')) { keep({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: q.get('expires_in') }); await A.load(); return { done: 'google' }; }
        if (q.get('confirmation_token')) { keep(await call('/verify', json('POST', { token: q.get('confirmation_token'), type: 'signup' }))); await A.load(); return { done: 'confirmed' }; }
        if (q.get('recovery_token')) { keep(await call('/verify', json('POST', { token: q.get('recovery_token'), type: 'recovery' }))); await A.load(); return { done: 'recovery' }; }
      } catch (e) { return { error: e.message }; }
      return null;
    }
  };
  root.MercyAccount = A;
})(this);
