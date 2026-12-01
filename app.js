(function () {
  'use strict';
  const E = window.MercyEngine, Net = window.MercyNet, Bots = window.MercyBots, Rank = window.MercyRank, Acct = window.MercyAccount;
  const Snd = window.MercySound || { play() { }, mood() { }, muted: () => true, sfx: () => false, music: () => false, setSfx() { }, setMusic() { }, toggleMute() { } };
  const FX = window.MercyFX, Tut = window.MercyTutorial;
  const app = document.getElementById('app');
  const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
  const BOT_MS = +Q.get('botms') || 1300;               // how long a bot "thinks" before playing
  const MM_MS = (+Q.get('mmsec') || 60) * 1000;          // how long a random match looks for players
  const WIDEN_MS = (+Q.get('mmwiden') || 30) * 1000;     // after this, look for anyone, not just players at your level
  const BACK_MS = (+Q.get('backsec') || 20) * 1000;      // after a Play the World game: time to say Rematch before going back
  const HOP_MS = 170;                                    // a piece hopping from one space to the next
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PIECE_IMG = p => 'assets/pieces/' + p + '.png';
  const CARD_IMG = c => { const k = E.CARD[c].kind; return 'assets/cards/' + E.CARD[c].side + '_' + (/^n\d$/.test(k) ? k[1] : k) + '.jpg'; };
  const KNAME = c => E.KIND[E.CARD[c].kind].name;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  const SHAPE = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
  const ORDER = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'swap', 'escape', 'revive', 'setback', 'no_mercy', 'interrupt', 'flip'];
  // profile pictures: a character and a colour
  const AVS = [['lion', '🦁', 'Lion'], ['tiger', '🐯', 'Tiger'], ['wolf', '🐺', 'Wolf'], ['fox', '🦊', 'Fox'], ['dragon', '🐉', 'Dragon'],
    ['eagle', '🦅', 'Eagle'], ['shark', '🦈', 'Shark'], ['owl', '🦉', 'Owl'], ['unicorn', '🦄', 'Unicorn'], ['panda', '🐼', 'Panda'],
    ['monkey', '🐵', 'Monkey'], ['trex', '🦖', 'T. rex'], ['robot', '🤖', 'Robot'], ['ghost', '👻', 'Ghost'], ['alien', '👽', 'Alien'],
    ['wizard', '🧙', 'Wizard'], ['cowboy', '🤠', 'Cowboy'], ['vampire', '🧛', 'Vampire'], ['prince', '🤴', 'Prince'], ['princess', '👸', 'Princess']];
  const COLS = [['gold', '#d9b45a', 'Gold'], ['ruby', '#c0262f', 'Ruby'], ['emerald', '#1f9d61', 'Emerald'], ['sapphire', '#2f6fdb', 'Sapphire'],
    ['amethyst', '#8340c9', 'Purple'], ['tangerine', '#e8742c', 'Orange'], ['teal', '#149e9e', 'Teal'], ['rose', '#e0569b', 'Pink']];
  const AV = {}, AVN = {}, COL = {};
  AVS.forEach(([k, e, n]) => { AV[k] = e; AVN[k] = n; }); COLS.forEach(([k, c]) => { COL[k] = c; });
  const okAv = x => (AV[x] ? x : null), okCol = x => (COL[x] ? x : null);
  const okPoints = r => (typeof r === 'number' && r >= 100 && r <= 5000 ? Math.round(r) : null);
  const anyOf = a => a[Math.floor(Math.random() * a.length)][0];
  const COACH = { av: 'owl', col: 'emerald', name: 'Coach Hoot' };
  // levels come in groups, each with a name and a colour
  const TIERS = ['', 'Bronze', 'Silver', 'Gold', 'Ruby', 'Diamond'];
  const tier = L => (L >= 20 ? 5 : L >= 15 ? 4 : L >= 10 ? 3 : L >= 5 ? 2 : 1);
  const tierName = L => TIERS[tier(L)];
  const prefs = store.get('mercy-me') || {};
  const S = {
    screen: 'home', mode: null, st: null, v: null, me: null, code: null, net: null,
    sel: null, tgt: null, unlocked: null, intPick: false, intWho: null, rpsSel: [], away: {}, links: {}, ack: {},
    nonce: 0, pend: null, pickFor: null, menu: false, rules: false, confirmLeave: false, busy: false, lastLogN: 0,
    myName: prefs.name || '', myPiece: prefs.piece || 'crown', joinCode: '',
    myAv: okAv(prefs.av) || anyOf(AVS.filter(a => a[0] !== 'owl' && a[0] !== 'robot')), myCol: okCol(prefs.col) || anyOf(COLS), avOpen: false, avDraft: null, tutDone: !!prefs.tutDone,
    bots: prefs.bots || 3, mmSize: prefs.mmSize || 4, mm: null, mmNone: null, botIntKey: null,
    botLevel: Bots.LEVELS.indexOf(prefs.botLevel) >= 0 ? prefs.botLevel : 'medium',
    acct: null, acctOK: false, acctView: 'signin', acctMsg: '', acctBusy: false, rankNote: null, rankSeen: null, rankDone: null,
    fxLogN: 0, fxPlayN: 0, flyFrom: null, hops: {}, handSeen: {}, winAt: 0, lvlShown: null, rainKey: null, ovHTML: '', turnKey: null, tutWait: 0, lb: null,
    setup: { players: [{ id: 'L1', name: '', piece: 'crown' }, { id: 'L2', name: '', piece: 'diamond' }] }
  };
  const savePrefs = () => store.set('mercy-me', { name: S.myName, piece: S.myPiece, bots: S.bots, mmSize: S.mmSize, botLevel: S.botLevel, av: S.myAv, col: S.myCol, tutDone: S.tutDone });
  if (!prefs.av) savePrefs();
  const mePic = () => ({ av: S.myAv, col: S.myCol, piece: S.myPiece });
  function avHTML(p, cls) { // a player's picture, or their game piece if they don't have one (games on one device)
    if (p && AV[p.av]) return `<span class="av ${cls || ''}" style="--c:${COL[p.col] || COL.gold}" role="img" aria-label="${esc(AVN[p.av])}"><span>${AV[p.av]}</span></span>`;
    return p && p.piece ? `<img class="av pc ${cls || ''}" src="${PIECE_IMG(p.piece)}" alt="${esc(E.PIECE_NAME[p.piece] || '')}">` : '';
  }
  const SPK_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const SPK_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const sndBtn = cls => `<button class="sndbtn ${cls || ''}" data-a="mute" aria-label="${Snd.muted() ? 'Turn sound on' : 'Turn sound off'}" title="${Snd.muted() ? 'Sound is off' : 'Sound is on'}">${Snd.muted() ? SPK_OFF : SPK_ON}</button>`;
  const COIN_IMGS = () => ['money', 'goldbar', 'diamond', 'chest'].map(PIECE_IMG);

  // ---------- your account and level
  function acctFrom(u) {
    if (!u) return null;
    const md = u.user_metadata || {}, m = Object.assign({ r: Rank.START, g: 0, w: 0, pend: null, av: null, col: null, hide: false }, md.mercy || {});
    return { email: u.email, name: String(md.full_name || (u.email || 'Player').split('@')[0]).slice(0, 16), mercy: m };
  }
  function adoptAv() { // your picture follows your account to every device
    if (!S.acct) return;
    const m = S.acct.mercy;
    if (okAv(m.av)) { S.myAv = m.av; if (okCol(m.col)) S.myCol = m.col; savePrefs(); }
    else { m.av = S.myAv; m.col = S.myCol; acctSave(); }
  }
  const myPoints = () => (S.acct ? S.acct.mercy.r : null);
  async function acctSave() {
    if (!S.acct) return;
    try { const u = await Acct.save({ mercy: S.acct.mercy }); if (u) S.acct.mercy = acctFrom(u).mercy; }
    catch (e) { toast("Couldn't save your level just now. It will try again after your next game.", 4500); }
  }
  function badge(r, big) { // small level badge: noticeable, but quiet. Bronze, Silver, Gold, Ruby, then Diamond.
    if (r == null) return '';
    const L = Rank.level(r);
    return `<span class="lv t${tier(L)}${big ? ' big' : ''}" title="Level ${L} · ${tierName(L)}" aria-label="Level ${L}, ${tierName(L)}">Lv ${L}</span>`;
  }
  const badgeOf = p => (S.mode === 'tut' && p.id === 'C' ? '<span class="lvtag">Coach</span>'
    : p.bot || (S.mode === 'bots' && p.id !== S.me) ? `<span class="lvtag">Robot · ${Bots.LEVEL_NAME[(S.v && S.v.botLevel) || 'medium']}</span>` : badge(p.r));
  // A game counts as a loss while it's going on, so leaving early costs the same as finishing last.
  // When it ends, that's swapped for the real result.
  function rankWatch(v) {
    if (!S.acct || !v || !v.gid || S.mode === 'local' || v.phase === 'lobby') return;
    const me = S.me, m = S.acct.mercy;
    if (!v.players.some(p => p.id === me)) return;
    const ratings = {}; v.players.forEach(p => { ratings[p.id] = p.r != null ? p.r : Rank.START; });
    if (!m.pend || m.pend.gid !== v.gid) {
      if (S.rankSeen === v.gid || v.phase === 'over') return;
      S.rankSeen = v.gid;
      const base = m.r; ratings[me] = base;
      m.pend = { gid: v.gid, base }; m.r = Rank.clamp(base + Rank.worst(v.players.map(p => p.id), ratings, me)); m.g = (m.g || 0) + 1;
      acctSave(); return;
    }
    if (v.phase === 'over' && S.rankDone !== v.gid) {
      S.rankDone = v.gid;
      const before = m.pend.base; ratings[me] = before;
      const after = Rank.clamp(before + Rank.change(v, ratings, me));
      m.r = after; m.pend = null; if (v.winner === me) m.w = (m.w || 0) + 1;
      S.rankNote = { gid: v.gid, before, after };
      acctSave();
      if (S.screen === 'game') drawOverlay(v);
    }
  }
  try { const m = /^#join-([a-z]{5})$/i.exec(location.hash); if (m) { S.joinCode = m[1].toUpperCase(); S.screen = 'online'; } } catch (e) { }

  // ---------- small helpers
  const pById = (v, id) => v.players.find(p => p.id === id);
  const seed = () => (Math.random() * 4294967296) >>> 0;
  const code5 = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
  const cssId = id => String(id).replace(/[^a-z0-9_-]/gi, '_');
  const cardsOf = p => (p.cards != null ? p.cards : p.hand.length);
  let toastT = 0;
  function toast(msg, ms) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 3200); }
  function spaceXY(k) { // centre of a board space, % of the board (from the printed board's grid)
    const S0 = 2642, a = 345, b = 2304, w = (b - a) / 9, c1 = a / 2 / S0 * 100, c2 = (b + S0) / 2 / S0 * 100, f = x => x / S0 * 100;
    if (k === 1) return [c2, c2];
    if (k <= 10) return [f(b - (k - 2 + 0.5) * w), c2];
    if (k === 11) return [c1, c2];
    if (k <= 20) return [c1, f(b - (k - 12 + 0.5) * w)];
    if (k === 21) return [c1, c1];
    if (k <= 30) return [f(a + (k - 22 + 0.5) * w), c1];
    if (k === 31) return [c2, c1];
    return [c2, f(a + (k - 32 + 0.5) * w)];
  }
  function cellSize(k) { // width/height of a space, % of the board
    if (k === 1 || k === 11 || k === 21 || k === 31) return [13, 13];
    return (k <= 10 || (k >= 22 && k <= 30)) ? [8.24, 12.8] : [12.8, 8.24];
  }
  function rpsIcon(s) {
    const g = 'fill="none" stroke="#f4dc95" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
    if (s === 'rock') return '<svg viewBox="0 0 64 64" aria-hidden="true"><path ' + g + ' d="M14 30c0-8 6-13 14-13h10c8 0 13 6 13 13v6c0 9-7 16-16 16h-6c-8 0-15-7-15-15z"/><path ' + g + ' d="M24 18v9M33 17v10M42 19v9"/></svg>';
    if (s === 'paper') return '<svg viewBox="0 0 64 64" aria-hidden="true"><path ' + g + ' d="M16 8h22l12 12v36H16z"/><path ' + g + ' d="M38 8v12h12M23 31h20M23 40h20"/></svg>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><circle ' + g + ' cx="18" cy="46" r="8"/><circle ' + g + ' cx="44" cy="48" r="8"/><path ' + g + ' d="M23 40L48 8M39 42L22 10"/></svg>';
  }

  // ---------- doing things
  function act(a, asId) {
    if (S.mode === 'tut') return tutAct(a);
    if (S.mode === 'client') return sendAct(a);
    const id = S.mode === 'local' ? (asId || localActor(a)) : S.me;
    const r = E.apply(S.st, id, a);
    if (!r.ok) { toast(r.error); return false; }
    if (a.t === 'start' && S.mode !== 'local') S.st.gid = Net.newId(); // each game has its own id, for levels
    changed(); return true;
  }
  function tutAct(a) { // in the tutorial you do what Coach Hoot asks, and the coach answers
    const st = S.st;
    if (!Tut.allows(st, a)) { const s = Tut.step(st); Snd.play('error'); toast('Coach Hoot says: ' + ((s && s.hint) || 'tap the button in my speech bubble.'), 3800); return false; }
    const r = E.apply(st, Tut.ME, a);
    if (!r.ok) { toast(r.error); return false; }
    Tut.afterYou(st, a);
    if (a.t === 'play' || a.t === 'interrupt') S.tutWait = Date.now() + 1500; // let the move play out before the coach talks
    changed();
    if (S.tutWait > Date.now()) setTimeout(() => { if (S.mode === 'tut' && S.screen === 'game') drawCoach(S.v); }, S.tutWait - Date.now() + 20);
    return true;
  }
  function localActor(a) {
    if (a.t === 'play' || a.t === 'skip') return S.unlocked;
    if (a.t === 'interrupt') return S.intWho;
    return S.st.players[0].id;
  }
  function changed() {
    S.sel = null; S.tgt = null; S.rpsSel = [];
    if (S.mode === 'local') {
      const v = S.st;
      if (v.phase === 'turn') { const A = v.players[E.actingIndex(v)]; if (S.unlocked !== A.id) S.unlocked = null; } else S.unlocked = null;
      store.set('mercy-local', S.st); S.v = S.st;
    } else if (S.mode === 'bots' || S.mode === 'tut') { S.v = E.view(S.st, S.me); if (S.mode === 'bots') store.set('mercy-local', S.st); }
    else if (S.mode === 'host') { S.v = E.view(S.st, S.me); broadcast(); }
    S.screen = S.v.phase === 'lobby' ? (S.mm ? 'searching' : 'lobby') : 'game';
    render();
    rankWatch(S.v);
    afterGame(S.v);
    if (S.mode === 'host' && S.mm) mmHostCheck();
    if (S.mode === 'host' && S.st.phase === 'over' && rematchReady()) setTimeout(doRematch, 700);
    botKick();
  }

  // ---------- rematch: after an online game everyone taps Rematch, and the host starts a new game in the same room
  function rematchReady() {
    const st = S.st; if (!st || st.phase !== 'over' || !st.again) return false;
    const here = st.players.filter(p => !S.away[p.id]), people = here.filter(p => !p.bot);
    return here.length >= 2 && people.length >= 1 && people.every(p => st.again[p.id]);
  }
  function doRematch() {
    const st = S.st; if (S.mode !== 'host' || !rematchReady()) return;
    clearInterval(S.backT);
    E.apply(st, S.me, { t: 'lobby' });
    Object.keys(S.away).forEach(id => E.removePlayer(st, id)); S.away = {};
    const me = pById(st, S.me); if (me) me.r = myPoints();
    if (st.players.length < 2) { changed(); return; }
    act({ t: 'start' });
  }

  // ---------- bots: they play for the computer players in "Play vs bots",
  // and in a random match the host's device plays for anyone whose connection dropped, so the game never gets stuck.
  let botT = 0;
  // Who the computer plays for: the robots (in Play vs bots, and robots the host added to a room with friends),
  // and, in Play the World, anyone whose connection dropped.
  const isRobot = (st, id) => (S.mode === 'bots' && id !== S.me) || !!((st.players.find(p => p.id === id) || {}).bot);
  const levelOf = (st, id) => (isRobot(st, id) ? (st.botLevel || 'medium') : 'hard');
  function botIds() {
    const st = S.st; if (!st) return [];
    if (S.mode === 'bots') return st.players.filter(p => p.id !== S.me).map(p => p.id);
    if (S.mode !== 'host') return [];
    const ids = st.players.filter(p => p.bot).map(p => p.id);
    if (S.mm && S.mm.role === 'host') Object.keys(S.away).forEach(id => { if (ids.indexOf(id) < 0 && st.players.some(p => p.id === id)) ids.push(id); });
    return ids;
  }
  function botKick() {
    clearTimeout(botT); botT = 0;
    const st = S.st;
    if (!st || (S.mode !== 'bots' && S.mode !== 'host') || ['vote', 'rps', 'turn'].indexOf(st.phase) < 0) return;
    const ids = botIds(); if (!ids.length) return;
    const room = S.mode === 'host'; // with people on other phones: robots wait a little longer so anyone can Interrupt them
    let plan = null;
    if (st.phase === 'turn') {
      const A = st.players[E.actingIndex(st)];
      if (st.actor === null) { // once per turn, a robot may cut in with an Interrupt card
        const key = st.turn + ':' + A.ts;
        if (S.botIntKey !== key) {
          S.botIntKey = key;
          const who = ids.find(id => id !== A.id && isRobot(st, id) && Bots.wantsInterrupt(st, id, levelOf(st, id)));
          if (who) plan = { id: who, a: { t: 'interrupt' }, key, ms: A.id === S.me || room ? BOT_MS * (1.3 + Math.random() * 2) : BOT_MS * 0.55 };
        }
      }
      if (!plan && ids.indexOf(A.id) >= 0) {
        const robot = isRobot(st, A.id);
        plan = { id: A.id, ms: !robot ? 2500 : room ? BOT_MS * 1.8 : E.canInterrupt(st, S.me) ? BOT_MS * 2.4 : BOT_MS };
      }
    } else {
      const id = ids.find(i => Bots.decide(st, i, levelOf(st, i)));
      if (id) plan = { id, ms: (isRobot(st, id) ? BOT_MS * 0.45 : 1500) * (0.6 + Math.random() * 0.8) };
    }
    if (!plan) return;
    botT = setTimeout(() => {
      botT = 0;
      if (S.st !== st) return;
      if (plan.key && (st.phase !== 'turn' || st.actor !== null || st.turn + ':' + st.players[st.turn].ts !== plan.key)) return botKick();
      const a = plan.a || Bots.decide(st, plan.id, levelOf(st, plan.id));
      if (!a) return botKick();
      const r = E.apply(st, plan.id, a);
      if (!r.ok) E.apply(st, plan.id, { t: 'auto' }); // never let a game get stuck
      changed();
    }, plan.ms);
  }
  // Robots in a room with friends: the host picks how many and how good. They fill free seats; a friend who joins a
  // full room takes a robot's seat.
  function setRobots(n, level) {
    const st = S.st; if (S.mode !== 'host' || !st || st.phase !== 'lobby') return;
    st.botLevel = level;
    let bots = st.players.filter(p => p.bot);
    while (bots.length > n) { E.removePlayer(st, bots[bots.length - 1].id); bots = st.players.filter(p => p.bot); }
    const add = Math.min(n - bots.length, 10 - st.players.length);
    Bots.names(add, st.players.map(p => p.name)).forEach(nm => {
      const id = 'R' + Net.newId(); E.addPlayer(st, { id, name: nm });
      Object.assign(pById(st, id), { bot: true, av: 'robot', col: anyOf(COLS) });
    });
    st.players.forEach(p => { if (p.bot) p.r = Bots.RATING[level]; });
    changed();
  }
  function sendAct(a) {
    if (S.pend) { toast('One moment…'); return false; }
    S.nonce++; S.pend = { n: S.nonce, a };
    S.net.send({ k: 'act', a, n: S.nonce });
    clearInterval(S.resT);
    if (Net.resendNeeded()) S.resT = setInterval(() => { if (!S.pend || !S.net) return clearInterval(S.resT); S.net.send({ k: 'act', a: S.pend.a, n: S.pend.n }); }, 2500);
    if (S.screen === 'game') drawHand(S.v);
    return true;
  }
  // host side
  function sendState(conn) {
    const cid = S.links[conn]; if (!cid || !S.net) return;
    const mm = S.mm && S.mm.role === 'host' && S.st.phase === 'lobby' ? { size: S.mm.size, left: mmLeft() } : null;
    S.net.send(conn, { k: 'state', s: E.view(S.st, cid), ack: S.ack[cid] || 0, me: cid, code: S.code, away: Object.keys(S.away), mm });
  }
  function broadcast() { for (const c in S.links) sendState(c); }
  function hostMsg(from, m) {
    if (!m || typeof m !== 'object' || S.mode !== 'host') return;
    if (m.k === 'hello') {
      const cid = String(m.cid || from).replace(/[^\w-]/g, '').slice(0, 40) || String(from);
      S.links[from] = cid; S.ack[cid] = 0;
      if (!pById(S.st, cid)) {
        if (S.st.phase !== 'lobby') { S.net.send(from, { k: 'err', m: 'This game has already started. Ask the host to start a new room.', fatal: true }); delete S.links[from]; return; }
        if (S.mm && S.st.players.length >= S.mm.size) { S.net.send(from, { k: 'err', m: 'This match is full.', fatal: true }); delete S.links[from]; return; }
        const bots = S.st.players.filter(p => p.bot);
        if (S.st.players.length >= 10 && bots.length) E.removePlayer(S.st, bots[bots.length - 1].id); // make room: one robot steps out
        const r = E.addPlayer(S.st, { id: cid, name: m.name, piece: m.piece });
        if (!r.ok) { S.net.send(from, { k: 'err', m: r.error, fatal: true }); delete S.links[from]; return; }
        toast(pById(S.st, cid).name + ' joined the room.');
      } else if (S.away[cid]) toast(pById(S.st, cid).name + ' is back.');
      delete S.away[cid];
      if (S.st.phase === 'lobby') { const pl = pById(S.st, cid); pl.r = okPoints(m.r); pl.av = okAv(m.av); pl.col = okCol(m.col); }
      changed(); return;
    }
    const cid = S.links[from]; if (!cid) return;
    if (m.k === 'act') {
      if (typeof m.n !== 'number' || m.n <= (S.ack[cid] || 0)) { sendState(from); return; }
      S.ack[cid] = m.n;
      if (m.a && m.a.t === 'again' && S.st.phase === 'over') { const pl = pById(S.st, cid); if (pl) pl.r = okPoints(m.a.r); } // their level after this game, for the rematch
      const r = E.apply(S.st, cid, m.a || {});
      if (!r.ok) S.net.send(from, { k: 'err', m: r.error, n: m.n });
      changed(); return;
    }
    if (m.k === 'bye') hostLeave(from);
  }
  function hostLeave(from) {
    const cid = S.links[from]; if (!cid || S.mode !== 'host') return;
    delete S.links[from];
    if (Object.values(S.links).indexOf(cid) >= 0) return;
    const p = pById(S.st, cid); if (!p) return;
    if (S.st.phase === 'lobby') { E.removePlayer(S.st, cid); toast(p.name + ' left the room.'); }
    else { S.away[cid] = true; toast(p.name + (S.mm ? ' lost connection. A bot plays for them until they come back.' : ' lost connection. You can play for them until they come back.'), 5000); }
    changed();
  }
  // client side
  function clientMsg(m) {
    if (!m || S.mode !== 'client') return;
    if (m.k === 'state') {
      const prev = S.v && S.v.phase;
      S.v = m.s; S.me = m.me; S.away = {}; (m.away || []).forEach(id => { S.away[id] = true; });
      if (prev === 'over' && S.v.phase === 'lobby' && S.net) S.net.send(helloMsg(S.me));
      if (S.mm) {
        if (m.mm) S.mm.deadline = Date.now() + m.mm.left;
        if (S.mm.joinDone) S.mm.joinDone(true);
        if (S.v.phase !== 'lobby') clearInterval(S.mmT);
      }
      if (S.pend && m.ack >= S.pend.n) S.pend = null;
      rankWatch(S.v); afterGame(S.v);
      const want = S.v.phase === 'lobby' ? (S.mm ? 'searching' : 'lobby') : 'game';
      if (want !== S.screen) { S.screen = want; render(); } else if (want === 'game') renderGame(); else render();
      return;
    }
    if (m.k === 'err') {
      if (m.fatal && S.mm && (S.mm.joinDone || !S.v || S.v.phase === 'lobby')) return mmClientLost(m.m);
      toast(m.m, 5000); if (S.pend && m.n === S.pend.n) S.pend = null; if (m.fatal) goHome(); else if (S.screen === 'game') renderGame(); return;
    }
    if (m.k === 'bye') {
      if (S.mm && (!S.v || S.v.phase === 'lobby')) return mmClientLost(m.m || 'The host closed the room.');
      if (S.mm && S.v && S.v.phase === 'over') return backToMatch();
      toast(m.m || 'The host closed the room.', 6000); goHome();
    }
  }
  const helloMsg = cid => ({ k: 'hello', cid, name: S.myName, piece: S.myPiece, r: myPoints(), av: S.myAv, col: S.myCol });
  function hostSelf(st) { Object.assign(st.players[0], { r: myPoints(), av: S.myAv, col: S.myCol }); } // the host's own level and picture
  function myCid(code) { // one id per browser tab, kept across a refresh so you rejoin as yourself
    let all = {}; try { all = JSON.parse(sessionStorage.getItem('mercy-cids')) || {}; } catch (e) { }
    if (!all[code]) { all[code] = 'c' + Net.newId(); try { sessionStorage.setItem('mercy-cids', JSON.stringify(all)); } catch (e) { } }
    return all[code];
  }
  function readOnline() {
    const n = document.getElementById('on-name'), c = document.getElementById('on-code');
    if (n) S.myName = n.value.trim().slice(0, 16);
    if (c) S.joinCode = c.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
    savePrefs();
  }
  async function createRoom() {
    readOnline(); if (!S.myName) return toast('Type your name first.');
    S.busy = true; render();
    for (let tries = 0; tries < 3; tries++) {
      const code = code5(), me = 'h' + Net.newId(), st = E.newGame('online', seed());
      E.addPlayer(st, { id: me, name: S.myName, piece: S.myPiece }); hostSelf(st);
      Object.assign(S, { mode: 'host', st, me, code, links: {}, ack: {}, away: {}, fxLogN: 0, fxPlayN: 0, handSeen: {}, hops: {} });
      try {
        S.net = await Net.host(code, { onJoin: () => { }, onMsg: hostMsg, onLeave: hostLeave });
        S.busy = false; S.v = E.view(st, me); S.screen = 'lobby'; render(); return;
      } catch (e) { if (tries === 2 || !/taken/.test(e.message)) { S.busy = false; S.mode = null; toast(e.message, 6000); render(); return; } }
    }
  }
  async function joinRoom() {
    readOnline();
    if (S.joinCode.length !== 5) return toast('Room codes have 5 letters.');
    if (!S.myName) return toast('Type your name first.');
    const code = S.joinCode, cid = myCid(code);
    S.busy = true; render();
    Object.assign(S, { mode: 'client', code, me: cid, v: null, nonce: 0, pend: null, fxLogN: 0, fxPlayN: 0, handSeen: {}, hops: {} });
    try {
      S.net = await Net.join(code, { onMsg: clientMsg, onClose: r => { if (S.mode === 'client') { toast(r, 6000); goHome(); } } }, cid);
      const hello = () => S.net && S.net.send(helloMsg(cid));
      hello(); clearInterval(S.helloT);
      S.helloT = setInterval(() => { if (!S.net || S.v) return clearInterval(S.helloT); hello(); }, 2500);
      S.busy = false; render();
    } catch (e) { S.busy = false; S.mode = null; S.code = null; toast(e.message, 6000); render(); }
  }
  function teardown() { // stop everything: room, bots, matchmaking
    clearTimeout(botT); botT = 0; clearInterval(S.backT); S.backGid = null;
    if (S.mm) { mmBeaconClose(); S.mm = null; }
    clearInterval(S.mmT);
    try { Net.mm.done(); } catch (e) { }
    if (S.net) { try { if (S.mode === 'host') { for (const c in S.links) S.net.send(c, { k: 'bye', m: 'The host closed the room.' }); } else if (S.mode === 'client') S.net.send({ k: 'bye' }); } catch (e) { } setTimeout((n => () => n.close())(S.net), 300); }
    clearInterval(S.resT); clearInterval(S.helloT);
    Object.assign(S, { mode: null, st: null, v: null, me: null, code: null, net: null, sel: null, tgt: null, unlocked: null, intPick: false, intWho: null, menu: false, confirmLeave: false, pend: null, links: {}, away: {}, busy: false, botIntKey: null, tutWait: 0, winAt: 0, hops: {}, ovHTML: '' });
    Snd.mood('mercy');
  }
  function goHome() { teardown(); S.screen = 'home'; render(); }

  // ---------- after an online game: everyone goes back to the room (friends) or to Play the World
  function afterGame(v) {
    if (!v || (S.mode !== 'host' && S.mode !== 'client')) return;
    if (v.phase !== 'over') { clearInterval(S.backT); S.backGid = null; return; }
    if (S.backGid === v.gid) return;
    S.backGid = v.gid;
    if (!S.mm) { if (S.screen === 'game') drawOverlay(v); return; } // friends: everyone can tap Rematch, or the host takes everyone back to the room
    S.backAt = Date.now() + BACK_MS + (S.mode === 'host' ? 1500 : 0);
    if (S.screen === 'game') drawOverlay(v); // show the countdown
    clearInterval(S.backT);
    S.backT = setInterval(() => {
      const left = Math.max(0, Math.ceil((S.backAt - Date.now()) / 1000)), el = document.getElementById('back-in');
      if (el) el.textContent = left;
      if (left > 0) return;
      clearInterval(S.backT);
      if (S.mm) backToMatch();
    }, 500);
  }
  function backToRoom() { // host: the room is open again, robots and all; anyone who left is taken off the list
    clearInterval(S.backT);
    const st = S.st; if (S.mode !== 'host' || S.mm || !st || st.phase !== 'over') return;
    E.apply(st, S.me, { t: 'lobby' });
    Object.keys(S.away).forEach(id => E.removePlayer(st, id)); S.away = {};
    const me = pById(st, S.me); if (me) me.r = myPoints();
    changed();
  }
  function backToMatch() { clearInterval(S.backT); teardown(); S.screen = 'match'; render(); }

  // ---------- random matches
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mmLeft = () => (S.mm ? Math.max(0, S.mm.deadline - Date.now()) : 0);
  const fmtLeft = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function mmBeaconClose() {
    const m = S.mm; if (!m) return;
    if (m.beacon) { m.beacon.close(); m.beacon = null; }
    if (m.anyBeacon) { m.anyBeacon.close(); m.anyBeacon = null; }
  }
  const mmWide = m => Date.now() - m.start >= WIDEN_MS; // after 30 seconds: anyone, not just players at your level
  function mmTicker() {
    clearInterval(S.mmT);
    S.mmT = setInterval(() => {
      if (!S.mm) return clearInterval(S.mmT);
      const m = S.mm, l = document.getElementById('mm-left'), bar = document.getElementById('mm-bar'), how = document.getElementById('mm-how');
      if (l) l.textContent = fmtLeft(mmLeft());
      if (bar) bar.style.width = (100 * mmLeft() / MM_MS).toFixed(1) + '%';
      if (how) how.textContent = mmWide(m) ? 'Looking for anyone' : 'Looking for players at your level';
      if (S.mode === 'host' && m.role === 'host') {
        mmHostCheck();
        if (S.mm !== m || !S.st || S.st.phase !== 'lobby') return;
        if (mmWide(m) && !m.anyBeacon && !m.anyBusy) mmOpenToAll(m);
        if (S.st.players.length === 1 && Date.now() - (m.lastScan || 0) > 6000) { m.lastScan = Date.now(); mmHostScan(m); }
      }
    }, 500);
  }
  function findMatch() {
    readOnline();
    if (!S.myName) return toast('Type your name first.');
    teardown();
    const now = Date.now(), pts = myPoints() != null ? myPoints() : Rank.START;
    const band = Math.max(0, Math.min(9, Math.floor((pts - 925) / 150) + 1)); // groups of 150 points, with new players (1000) in the middle of one
    const m = S.mm = { size: S.mmSize, band, start: now, deadline: now + MM_MS, own: now + MM_MS, role: null, beacon: null, anyBeacon: null, joinDone: null,
      pool: 'p' + S.mmSize + '-b' + band, anyPool: 'p' + S.mmSize + '-any' };
    S.mmNone = null; S.screen = 'searching'; render(); mmTicker();
    mmSearch(m);
  }
  const SLOTS = () => Array.from({ length: Net.mm.slots }, (_, i) => i + 1);
  function mmOpen(m, pools, answers) { // every match that still has space, fullest first, then your own level, then the lowest signpost
    const seen = {}, out = [];
    pools.forEach((pl, i) => SLOTS().forEach(s => {
      const a = answers[i][s];
      if (a && a.open && a.code && !seen[a.code]) { seen[a.code] = 1; out.push({ pool: pl, slot: s, a }); }
    }));
    return out.sort((x, y) => (y.a.players - x.a.players) || ((x.pool === m.pool ? 0 : 1) - (y.pool === m.pool ? 0 : 1)) || (x.slot - y.slot));
  }
  async function mmSearch(m) {
    const alive = () => S.mm === m;
    try {
      while (alive() && Date.now() < m.own) {
        // 1. ask every signpost at once (players at your level; after 30 seconds, anyone too): join a match with space
        const pools = mmWide(m) ? [m.pool, m.anyPool] : [m.pool];
        const answers = await Promise.all(pools.map(pl => Net.mm.askMany(pl, SLOTS(), 4500)));
        if (!alive()) return;
        for (const o of mmOpen(m, pools, answers)) { if (await mmJoin(m, o.a.code)) return; if (!alive()) return; }
        // 2. nothing open: take the first free signpost for your level and wait for others
        for (const s of SLOTS()) {
          if (answers[0][s] || !alive() || Date.now() >= m.own) continue; // held by a full or started match
          const b = await Net.mm.claim(m.pool, s, mmAnswer);
          if (!alive()) { if (b) b.close(); return; }
          if (b) return mmBecomeHost(m, b, s);
          const r = (await Net.mm.askMany(m.pool, [s], 7000))[s]; // someone took it a moment ago: join them
          if (!alive()) return;
          if (r && r.open && r.code && await mmJoin(m, r.code)) return;
          if (!alive()) return;
        }
        await sleep(1500); // every signpost was busy: look again
      }
      if (alive()) mmNobody();
    } catch (e) { if (alive()) { teardown(); S.screen = 'match'; render(); toast(e.message || String(e), 6000); } }
  }
  async function mmOpenToAll(m) { // after 30 seconds, also put up a signpost that people at any level can find
    m.anyBusy = true;
    try {
      for (const s of SLOTS()) {
        if (S.mm !== m || m.anyBeacon) break;
        const b = await Net.mm.claim(m.anyPool, s, mmAnswer);
        if (S.mm !== m || (S.st && S.st.phase !== 'lobby')) { if (b) b.close(); break; }
        if (b) { m.anyBeacon = b; m.anySlot = s; break; }
      }
    } catch (e) { } finally { m.anyBusy = false; }
  }
  async function mmHostScan(m) { // waiting alone: if another match has more people (or the same, on a lower signpost), join that one instead
    if (m.scanning) return; m.scanning = true;
    try {
      const wide = mmWide(m), pools = wide ? [m.pool, m.anyPool] : [m.pool];
      const mine = { [m.pool]: m.slot, [m.anyPool]: m.anySlot };
      const answers = await Promise.all(pools.map(pl => Net.mm.askMany(pl, SLOTS().filter(s => s !== mine[pl]), 4500)));
      if (S.mm !== m || S.mode !== 'host' || !S.st || S.st.phase !== 'lobby' || S.st.players.length !== 1 || mmLeft() < 6000) return;
      const best = mmOpen(m, pools, answers).filter(o => o.a.code !== S.code && (o.a.players > 1 || (mine[o.pool] != null && o.slot < mine[o.pool])))[0];
      if (!best) return;
      mmBeaconClose();
      const n = S.net; S.net = null; if (n) { try { n.close(); } catch (e) { } }
      Object.assign(S, { mode: null, st: null, v: null, me: null, code: null, links: {}, ack: {}, away: {} });
      m.role = null; m.slot = null; m.anySlot = null;
      if (await mmJoin(m, best.a.code)) return;
      if (S.mm === m) mmSearch(m);
    } catch (e) { } finally { m.scanning = false; }
  }
  async function mmAnswer() { // someone asked our signpost: send our room code while there's space
    for (let i = 0; i < 50 && S.mm && S.mm.role === 'host' && !S.code; i++) await sleep(200);
    const m = S.mm;
    if (!m || m.role !== 'host' || S.mode !== 'host' || !S.st || S.st.phase !== 'lobby') return { open: false };
    return { open: S.st.players.length < m.size && mmLeft() > 4000, code: S.code, size: m.size, players: S.st.players.length };
  }
  async function mmBecomeHost(m, beacon, slot) {
    m.role = 'host'; m.beacon = beacon; m.slot = slot; m.lastScan = Date.now();
    try { Net.mm.done(); } catch (e) { }
    for (let tries = 0; tries < 3; tries++) {
      const code = code5(), me = 'h' + Net.newId(), st = E.newGame('online', seed());
      E.addPlayer(st, { id: me, name: S.myName, piece: S.myPiece }); hostSelf(st);
      try {
        const net = await Net.host(code, { onJoin: () => { }, onMsg: hostMsg, onLeave: hostLeave });
        if (S.mm !== m) { net.close(); return; }
        Object.assign(S, { mode: 'host', st, me, code, net, links: {}, ack: {}, away: {}, fxLogN: 0, fxPlayN: 0, handSeen: {}, hops: {} });
        changed(); return;
      } catch (e) {
        if (S.mm !== m) return;
        if (tries === 2 || !/taken/.test(e.message)) { teardown(); S.screen = 'match'; render(); toast(e.message, 6000); return; }
      }
    }
  }
  function mmJoin(m, code) { // -> true once we're in their room
    return new Promise(resolve => {
      const cid = myCid(code);
      let settled = false, t = 0;
      const finish = ok => {
        if (settled) return; settled = true; clearTimeout(t); m.joinDone = null;
        if (!ok && S.mm === m) {
          const n = S.net; S.net = null; clearInterval(S.helloT); clearInterval(S.resT);
          if (n) { try { n.close(); } catch (e) { } }
          m.role = null; Object.assign(S, { mode: null, code: null, me: null, v: null });
        }
        if (ok) { try { Net.mm.done(); } catch (e) { } }
        resolve(ok);
      };
      m.role = 'client'; m.joinDone = finish;
      Object.assign(S, { mode: 'client', code, me: cid, v: null, nonce: 0, pend: null, fxLogN: 0, fxPlayN: 0, handSeen: {}, hops: {} });
      t = setTimeout(() => finish(false), 12000);
      Net.join(code, { onMsg: clientMsg, onClose: r => { if (S.mm === m) mmClientLost(r); } }, cid).then(net => {
        if (settled || S.mm !== m) { try { net.close(); } catch (e) { } return; }
        S.net = net;
        const hello = () => S.net && S.net.send(helloMsg(cid));
        hello(); clearInterval(S.helloT);
        S.helloT = setInterval(() => { if (!S.net || S.v) return clearInterval(S.helloT); hello(); }, 2500);
      }, () => finish(false));
    });
  }
  function mmClientLost(reason) { // our match closed: before it started we keep looking, after it started we go home
    const m = S.mm;
    if (!m || S.mode !== 'client') return;
    if (m.joinDone) return m.joinDone(false);
    if (S.v && S.v.phase === 'over') return backToMatch();
    if (S.v && S.v.phase !== 'lobby') { toast(reason, 6000); goHome(); return; }
    const n = S.net; S.net = null; clearInterval(S.helloT); clearInterval(S.resT);
    if (n) { try { n.close(); } catch (e) { } }
    Object.assign(S, { mode: null, code: null, me: null, v: null });
    m.role = null; m.deadline = m.own;
    toast('That match closed. Still looking…', 3500);
    S.screen = 'searching'; render(); mmTicker();
    mmSearch(m);
  }
  function mmHostCheck() { // start when full; when time is up start with 2 or more, otherwise stop looking
    const m = S.mm; if (!m || S.mode !== 'host' || m.role !== 'host' || !S.st) return;
    if (S.st.phase !== 'lobby') { mmBeaconClose(); clearInterval(S.mmT); try { Net.mm.done(); } catch (e) { } return; }
    const n = S.st.players.length;
    if (n >= m.size || (mmLeft() <= 0 && n >= 2)) { mmBeaconClose(); act({ t: 'start' }); return; }
    if (mmLeft() <= 0) mmNobody();
  }
  function mmNobody() {
    const size = S.mm ? S.mm.size : S.mmSize;
    teardown();
    S.mmNone = { size }; S.screen = 'mmnone'; render();
  }

  // ---------- screens
  function render() {
    if (S.screen === 'game' && S.v) return renderGame();
    let html = '';
    if (S.screen === 'local') html = localHTML();
    else if (S.screen === 'online') html = onlineHTML();
    else if (S.screen === 'bots') html = botsHTML();
    else if (S.screen === 'match') html = matchHTML();
    else if (S.screen === 'searching' && S.mm) html = searchingHTML();
    else if (S.screen === 'mmnone') html = mmNoneHTML();
    else if (S.screen === 'account') html = acctHTML();
    else if (S.screen === 'learn') html = learnHTML();
    else if (S.screen === 'leaders') html = leadersHTML();
    else if (S.screen === 'lobby' && S.v) html = lobbyHTML();
    else html = homeHTML();
    if (S.screen !== 'game') Snd.mood('mercy');
    app.innerHTML = html + pieceMenuHTML() + avMenuHTML() + (S.rules ? '<div class="overlay" id="rules-ov">' + rulesHTML() + '</div>' : '');
  }
  function homeHTML() {
    const saved = store.get('mercy-local');
    return `<main class="home">
      ${sndBtn('corner')}
      <div class="hero"><img src="assets/title.jpg" alt="MERCY box art: one king's face split down the middle, gold and smiling on one side, red-eyed on the other"></div>
      <div class="homectl">
        <h1 class="logo">MERCY</h1>
        <p class="tag">A game of luck, risk, and second chances.</p>
        ${S.acct ? `<button class="acct" data-a="go-account" aria-label="Your account">${avHTML(mePic(), 'xs')}<span>${esc(S.acct.name)}</span>${badge(S.acct.mercy.r)}</button>`
          : `<button class="acct guest" data-a="${S.acctOK ? 'go-account' : 'avpick'}">${avHTML(mePic(), 'xs')}<span>${S.acctOK ? 'Sign in to save your level' : 'Pick your picture'}</span></button>`}
        <div class="btns">
          ${saved && saved.players && saved.phase !== 'over' && saved.phase !== 'lobby' ? '<button class="btn gold" data-a="resume">Continue your game</button>' : ''}
          <button class="btn gold" data-a="go-local">Play on one device</button>
          <button class="btn gold" data-a="go-bots">Play vs bots</button>
          <button class="btn red" data-a="go-online">Play with friends</button>
          ${Net.kind() === 'peer' ? '<button class="btn red" data-a="go-match">Play the World</button>' : ''}
          <div class="btnrow"><button class="btn ghost" data-a="go-learn">How to play${S.tutDone ? '' : '<span class="newtag">New</span>'}</button><button class="btn ghost" data-a="go-leaders">Leaderboard</button></div>
        </div>
        <p class="meta">2–10 players · All ages · 45–90 minutes</p>
        <p class="credit">Created by Omar Daraghmeh &amp; Yahya Mansoor Quraishi</p>
      </div></main>`;
  }
  function localHTML() {
    const ps = S.setup.players;
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>Who's playing?</h2>
      <p class="sub">Pass one phone or laptop around the table. Tap a piece to change it. Your cards stay hidden until you tap your name.</p>
      <ol class="plist">${ps.map((p, i) => `<li class="prow">
        <button class="tokbtn" data-a="pickpiece" data-i="${i}" aria-label="Change the piece for player ${i + 1}"><img src="${PIECE_IMG(p.piece)}" alt="${esc(E.PIECE_NAME[p.piece])}"></button>
        <input class="inp" data-i="${i}" maxlength="16" placeholder="Player ${i + 1}" value="${esc(p.name)}" aria-label="Name of player ${i + 1}">
        ${ps.length > 2 ? `<button class="x" data-a="rmplayer" data-i="${i}" aria-label="Remove player ${i + 1}">×</button>` : ''}</li>`).join('')}</ol>
      ${ps.length < 10 ? '<button class="btn ghost" data-a="addplayer">+ Add a player</button>' : '<p class="small">10 players is the most.</p>'}
      <button class="btn gold wide" data-a="startlocal">Start the game</button>
    </main>`;
  }
  function onlineHTML() {
    const k = Net.kind();
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>Play with friends</h2>
      <p class="sub">Everyone plays on their own phone or computer. One person creates a room and sends the 5-letter code to the others.</p>
      ${meRows()}
      <div class="twocol">
        <div class="card2"><h3>Start a room</h3><p>You get a code to send your friends. Your device runs the game, so keep this page open.</p><button class="btn gold wide" data-a="create" ${S.busy ? 'disabled' : ''}>Create a room</button></div>
        <div class="card2"><h3>Join a room</h3><input class="inp code" id="on-code" maxlength="5" placeholder="ABCDE" value="${esc(S.joinCode)}" autocapitalize="characters" autocomplete="off" aria-label="Room code"><button class="btn red wide" data-a="join" ${S.busy ? 'disabled' : ''}>Join</button></div>
      </div>
      ${S.busy ? '<p class="note">Connecting…</p>' : ''}
      ${k === 'room' ? '<p class="note">You are playing inside Claude, so only people who can open this page can join your room. The public website version lets anyone join.</p>' : ''}
    </main>`;
  }
  const meRows = () => `<label class="lab">Your name<input class="inp" id="on-name" maxlength="16" placeholder="Your name" value="${esc(S.myName)}" autocomplete="nickname"></label>
      <div class="row merow"><span class="mecell"><span class="lab" style="margin:0">Your picture</span><button class="avbtn" data-a="avpick" aria-label="Change your picture">${avHTML(mePic(), 'm')}</button></span>
      <span class="mecell"><span class="lab" style="margin:0">Your piece</span><button class="tokbtn" data-a="pickmine" aria-label="Change your piece"><img src="${PIECE_IMG(S.myPiece)}" alt=""></button><span class="pname">${esc(E.PIECE_NAME[S.myPiece])}</span></span></div>`;
  const stepper = (label, val, lo, hi, minus, plus, what) => `<div class="row"><span class="lab" style="margin:0">${label}</span>
      <div class="stepper"><button class="stp" data-a="${minus}" ${val <= lo ? 'disabled' : ''} aria-label="One less ${what}">−</button><b aria-live="polite">${val}</b><button class="stp" data-a="${plus}" ${val >= hi ? 'disabled' : ''} aria-label="One more ${what}">+</button></div></div>`;
  function botsHTML() {
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>Play vs bots</h2>
      <p class="sub">You play on this device against computer players.</p>
      ${meRows()}
      ${stepper('How many bots?', S.bots, 1, 9, 'botsminus', 'botsplus', 'bot')}
      <p class="small">That's a ${S.bots + 1}-player game: you and ${S.bots} bot${S.bots > 1 ? 's' : ''}.</p>
      <span class="lab">How good are the bots?</span>
      <div class="seg" role="radiogroup" aria-label="Bot level">${Bots.LEVELS.map(l => `<button role="radio" aria-checked="${S.botLevel === l}" class="${S.botLevel === l ? 'on' : ''}" data-a="botlevel" data-l="${l}">${Bots.LEVEL_NAME[l]}</button>`).join('')}</div>
      <p class="small">${{ easy: 'Easy: they make lots of mistakes. Good for learning.', medium: 'Medium: they play okay but slip up.', hard: 'Hard: they pick the best card every time.', expert: 'Expert: they think a few turns ahead. Very tough.' }[S.botLevel]}</p>
      <button class="btn gold wide" data-a="startbots">Start the game</button>
    </main>`;
  }
  function matchHTML() {
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>Play the World</h2>
      <p class="sub">Play online with other people who are looking for a game right now. Everyone plays on their own phone or computer.</p>
      ${meRows()}
      ${stepper('How many players?', S.mmSize, 2, 10, 'mmminus', 'mmplus', 'player')}
      <p class="small">Counting you. You only play with people who picked the same number.</p>
      <button class="btn red wide" data-a="findmatch">Find a match</button>
      <p class="note">The game starts by itself when ${S.mmSize} people are in. If it isn't full after 1 minute, it starts with whoever joined. If nobody joins, it stops looking.</p>
    </main>`;
  }
  function searchingHTML() {
    const m = S.mm, v = S.v && S.v.phase === 'lobby' ? S.v : null;
    const ps = v ? v.players : [{ id: '_me', name: S.myName, piece: S.myPiece, r: myPoints(), av: S.myAv, col: S.myCol }], meId = v ? S.me : '_me';
    return `<main class="page">
      <h2>Finding players…</h2>
      <p class="sub"><span id="mm-how">${mmWide(m) ? 'Looking for anyone' : 'Looking for players at your level'}</span> · A ${m.size}-player game · <b id="mm-left" class="mmleft">${fmtLeft(mmLeft())}</b> left</p>
      <div class="mmbar" aria-hidden="true"><i id="mm-bar" style="width:${(100 * mmLeft() / MM_MS).toFixed(1)}%"></i></div>
      <h3>Players (${ps.length} of ${m.size})</h3>
      <ul class="lobbyl">${ps.map(p => `<li>${avHTML(p)}<b>${esc(p.name)}</b>${badge(p.r)}${p.id === meId ? '<span class="tag2">you</span>' : '<span class="tag2 sp"></span>'}<img class="lpc" src="${PIECE_IMG(p.piece)}" alt="${esc(E.PIECE_NAME[p.piece])}" title="${esc(E.PIECE_NAME[p.piece])}"></li>`).join('')}</ul>
      <p class="small">The game starts by itself when ${m.size} players are in, or when the time runs out if at least 2 are in.</p>
      <button class="btn ghost wide" data-a="mmcancel">Cancel</button>
    </main>`;
  }
  function mmNoneHTML() {
    const size = (S.mmNone && S.mmNone.size) || S.mmSize;
    return `<main class="page">
      <h2>Nobody joined</h2>
      <p class="sub">No one else looked for a ${size}-player game in the last minute, so the search stopped.</p>
      <button class="btn red wide" data-a="findmatch">Try again</button>
      <button class="btn ghost wide" data-a="go-match">Back</button>
    </main>`;
  }
  function acctHTML() {
    const busy = S.acctBusy ? 'disabled' : '', msg = S.acctMsg ? `<p class="note" role="status">${esc(S.acctMsg)}</p>` : '';
    const back = '<button class="back" data-a="home">← Back</button>';
    if (S.acct && S.acctView !== 'newpass') {
      const m = S.acct.mercy, L = Rank.level(m.r), next = Rank.levelStart(L + 1) - m.r;
      const nextTier = [5, 10, 15, 20].find(x => x > L);
      return `<main class="page">${back}
        <div class="acchead"><button class="avbtn" data-a="avpick" aria-label="Change your picture">${avHTML(mePic(), 'l')}<span class="avedit">Change</span></button><h2>${esc(S.acct.name)}</h2></div>
        <div class="lvbig">${badge(m.r, true)}<div><b>Level ${L} · ${tierName(L)}</b><span>${m.r} points · ${next} more for Level ${L + 1}</span></div></div>
        <div class="mmbar" aria-hidden="true"><i style="width:${(100 * Rank.toNext(m.r)).toFixed(1)}%"></i></div>
        <p class="small">${m.g || 0} game${m.g === 1 ? '' : 's'} · ${m.w || 0} win${m.w === 1 ? '' : 's'}${nextTier ? ` · ${tierName(nextTier)} starts at Level ${nextTier}` : ''} · signed in as ${esc(S.acct.email || '')}</p>
        <div class="tiers" aria-label="Level groups">${[1, 5, 10, 15, 20].map(x => `<span class="lv t${tier(x)}${tier(L) === tier(x) ? ' on' : ''}">${tierName(x)} · ${x}+</span>`).join('')}</div>
        <p class="note">Finish ahead of other players to gain points, finish behind them and you lose some. Every 50 points is a level, so your level can go up or down. Beating stronger players, or harder bots, is worth more. Leaving a game before it ends counts as finishing last.</p>
        <label class="chk"><input type="checkbox" id="ac-hide" ${m.hide ? '' : 'checked'}> Show me on the leaderboard</label>
        <label class="lab">Your name<input class="inp" id="ac-name" maxlength="16" value="${esc(S.acct.name)}" autocomplete="nickname"></label>
        <div class="row"><button class="btn ghost" data-a="acname" ${busy}>Save name</button><button class="btn ghost" data-a="acout" ${busy}>Sign out</button></div>
        ${msg}</main>`;
    }
    if (!S.acctOK) return `<main class="page">${back}<h2>Accounts</h2><p class="sub">Signing in isn't switched on for this website yet.</p></main>`;
    const v = S.acctView;
    if (v === 'check') return `<main class="page">${back}<h2>Check your email</h2>
      <p class="sub">We sent a link to <b>${esc(S.acctEmail || 'your email')}</b>. Open it to finish making your account. If it isn't there, look in Spam or Junk.</p>
      <button class="btn ghost wide" data-a="acview" data-v="signin">Back to sign in</button></main>`;
    if (v === 'newpass') return `<main class="page">${back}<h2>Choose a new password</h2>
      <label class="lab">New password<input class="inp" id="ac-pass" type="password" autocomplete="new-password"></label>
      <button class="btn red wide" data-a="acnewpass" ${busy}>Save password</button>${msg}</main>`;
    const google = Acct.google() ? `<button class="btn gold wide" data-a="acgoogle" ${busy}>Continue with Google</button><p class="or">or use your email</p>` : '';
    const title = v === 'signup' ? 'Make an account' : v === 'forgot' ? 'Forgot your password?' : 'Save your level';
    return `<main class="page">${back}<h2>${title}</h2>
      <p class="sub">${v === 'forgot' ? "Type your email and we'll send you a link to choose a new password." : 'Sign in to keep your level on every phone and computer.'}</p>
      ${v === 'forgot' ? '' : google}
      ${v === 'signup' ? `<label class="lab">Your name<input class="inp" id="ac-name" maxlength="16" value="${esc(S.acctName || S.myName)}" autocomplete="nickname"></label>` : ''}
      <label class="lab">Email<input class="inp" id="ac-email" type="email" autocomplete="email" value="${esc(S.acctEmail || '')}"></label>
      ${v === 'forgot' ? '' : `<label class="lab">Password<input class="inp" id="ac-pass" type="password" autocomplete="${v === 'signup' ? 'new-password' : 'current-password'}"></label>`}
      ${v === 'signup' ? `<button class="btn red wide" data-a="acup" ${busy}>Make my account</button>`
        : v === 'forgot' ? `<button class="btn red wide" data-a="acforgot" ${busy}>Send me a link</button>`
        : `<button class="btn red wide" data-a="acin" ${busy}>Sign in</button>`}
      ${msg}
      <div class="row links">${v === 'signin' ? '<button class="linkbtn" data-a="acview" data-v="signup">New here? Make an account</button><button class="linkbtn" data-a="acview" data-v="forgot">Forgot your password?</button>'
        : '<button class="linkbtn" data-a="acview" data-v="signin">Back to sign in</button>'}</div>
    </main>`;
  }
  const nBots = v => v.players.filter(p => p.bot).length;
  function robotsHTML(v) { // host only: add robots to the room, and pick how good they are
    const n = nBots(v), people = v.players.length - n, lvl = v.botLevel || S.botLevel;
    return `<div class="robots"><h3>Robots</h3>
      ${stepper('How many robots?', n, 0, 10 - people, 'rbminus', 'rbplus', 'robot')}
      <span class="lab">How good are the robots?</span>
      <div class="seg" role="radiogroup" aria-label="Robot level">${Bots.LEVELS.map(l => `<button role="radio" aria-checked="${lvl === l}" class="${lvl === l ? 'on' : ''}" data-a="rblevel" data-l="${l}">${Bots.LEVEL_NAME[l]}</button>`).join('')}</div>
      <p class="small">${n ? 'Your phone plays for the robots, so keep the game open. ' : ''}If the room is full, a friend who joins takes a robot's seat.</p></div>`;
  }
  function lobbyHTML() {
    const v = S.v, host = S.mode === 'host', me = pById(v, S.me);
    return `<main class="page">
      <button class="back" data-a="leave">← Leave</button>
      <h2>Room <span class="code">${esc(S.code)}</span></h2>
      <p class="sub">${host ? 'Send this code to your friends. They open the game, tap <b>Play with friends</b>, and join with it.' : "You're in! Waiting for the host to start the game."}</p>
      <div class="row"><button class="btn ghost sm" data-a="copycode">Copy the code</button>${Net.kind() === 'peer' ? '<button class="btn ghost sm" data-a="copylink">Copy an invite link</button>' : ''}</div>
      <h3>Players (${v.players.length} of 10)</h3>
      <ul class="lobbyl">${v.players.map((p, i) => `<li>${avHTML(p)}<b>${esc(p.name)}</b>${badgeOf(p)}${i === 0 ? '<span class="tag2">host</span>' : ''}${p.id === S.me ? '<span class="tag2">you</span>' : ''}${i !== 0 && p.id !== S.me ? '<span class="tag2 sp"></span>' : ''}<img class="lpc" src="${PIECE_IMG(p.piece)}" alt="${esc(E.PIECE_NAME[p.piece])}" title="${esc(E.PIECE_NAME[p.piece])}"></li>`).join('')}</ul>
      ${host ? robotsHTML(v) : nBots(v) ? `<p class="small">${nBots(v)} robot${nBots(v) > 1 ? 's' : ''} playing at ${Bots.LEVEL_NAME[v.botLevel || 'medium']} level. The host can change them.</p>` : ''}
      ${me ? `<div class="row"><span class="lab" style="margin:0">Your piece</span><button class="tokbtn" data-a="pickmine" aria-label="Change your piece"><img src="${PIECE_IMG(me.piece)}" alt=""></button><span class="pname">${esc(E.PIECE_NAME[me.piece])}</span></div>` : ''}
      ${host ? `<button class="btn gold wide" data-a="hoststart" ${v.players.length < 2 ? 'disabled' : ''}>${v.players.length < 2 ? 'Waiting for at least 1 more player…' : 'Start the game with ' + v.players.length + ' players'}</button>` : ''}
    </main>`;
  }
  function pieceMenuHTML() {
    if (S.pickFor == null) return '';
    let taken = new Set(), cur;
    if (S.pickFor === 'me') {
      if (S.screen === 'lobby' && S.v) { S.v.players.forEach(p => { if (p.id !== S.me) taken.add(p.piece); }); cur = (pById(S.v, S.me) || {}).piece; } else cur = S.myPiece;
    } else { S.setup.players.forEach((p, i) => { if (i !== S.pickFor) taken.add(p.piece); }); cur = S.setup.players[S.pickFor].piece; }
    return `<div class="pop" role="dialog" aria-label="Pick a piece"><div class="popbox"><h3>Pick a piece</h3>
      <div class="pgrid">${E.PIECES.map(pc => `<button data-a="setpiece" data-p="${pc}" class="${pc === cur ? 'on' : ''}" ${taken.has(pc) ? 'disabled' : ''}><img src="${PIECE_IMG(pc)}" alt=""><span>${esc(E.PIECE_NAME[pc])}</span></button>`).join('')}</div>
      <button class="btn ghost" data-a="closepop">Close</button></div></div>`;
  }
  function avMenuHTML() { // pick your picture: a character and a colour
    if (!S.avOpen || !S.avDraft) return '';
    const d = S.avDraft;
    return `<div class="pop" role="dialog" aria-label="Pick your picture"><div class="popbox">
      <div class="avtop">${avHTML(d, 'l')}<div><h3>Your picture</h3><p class="small">Everyone sees it next to your name.</p></div></div>
      <div class="avgrid">${AVS.map(([k, e, n]) => `<button data-a="avset" data-k="${k}" class="${d.av === k ? 'on' : ''}" aria-label="${n}" title="${n}">${avHTML({ av: k, col: d.col }, 's')}</button>`).join('')}</div>
      <div class="colrow" role="radiogroup" aria-label="Colour">${COLS.map(([k, c, n]) => `<button data-a="colset" data-k="${k}" class="sw ${d.col === k ? 'on' : ''}" style="--c:${c}" role="radio" aria-checked="${d.col === k}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
      <div class="row"><button class="btn gold" data-a="avsave">Save</button><button class="btn ghost" data-a="avclose">Cancel</button></div>
    </div></div>`;
  }
  function learnHTML() {
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>How to play</h2>
      <div class="twocol">
        <div class="card2 coachcard">${avHTML(COACH, 'l')}<h3>Practice with Coach Hoot</h3><p>A quick practice game. The Coach shows you every card, step by step. About 3 minutes.</p><button class="btn gold wide" data-a="tutstart">Start the tutorial</button></div>
        <div class="card2"><h3>Read the rules</h3><p>Everything on one page: how to win, the spaces and every card.</p><button class="btn ghost wide" data-a="rules">Open the rules</button></div>
      </div>
    </main>`;
  }
  // ---------- leaderboard: the best players with an account, from the website's own little server program
  function lbRow(p, rank, mine) {
    const L = Rank.level(p.r);
    return `<li class="${mine ? 'me' : ''}"><span class="rk${rank <= 3 ? ' r' + rank : ''}">${rank}</span>${avHTML(p, 's')}
      <span class="lbn"><b>${esc(p.name)}${mine ? ' <em>(you)</em>' : ''}</b><small>${p.w || 0} win${p.w === 1 ? '' : 's'} · ${p.g || 0} game${p.g === 1 ? '' : 's'}</small></span>
      <span class="lbl">${badge(p.r)}<small>${tierName(L)}</small></span></li>`;
  }
  function leadersHTML() {
    const L = S.lb;
    let body = '', mine = '';
    if (!L || L.loading) body = '<p class="note">Loading the leaderboard…</p>';
    else if (L.error) body = `<p class="note">${esc(L.error)}</p>`;
    else if (!L.players.length) body = '<p class="note">Nobody is on the leaderboard yet. Sign in and play a game to be the first!</p>';
    else body = `<ol class="lb">${L.players.map((p, i) => lbRow(p, i + 1, !!L.mine && p.k === L.mine)).join('')}</ol>`;
    if (L && !L.loading && !L.error) {
      if (!S.acct) mine = S.acctOK ? '<p class="small"><button class="linkbtn" data-a="go-account">Sign in</button> and play to get on the leaderboard.</p>' : '';
      else if (L.me && L.me.rank > L.players.length) mine = `<h3>Your place</h3><ol class="lb">${lbRow(L.me, L.me.rank, true)}</ol>`;
      else if (!L.me) mine = `<p class="small">${S.acct.mercy.hide ? "You're hidden from the leaderboard. You can change that on your account page." : 'Play a game against bots or online to get on the leaderboard.'}</p>`;
    }
    return `<main class="page">
      <button class="back" data-a="home">← Back</button>
      <h2>Leaderboard</h2>
      <p class="sub">The best MERCY players. Win games to climb!${L && L.total ? ` ${L.total} player${L.total === 1 ? '' : 's'} so far.` : ''}</p>
      ${body}${mine}
      <div class="row"><button class="btn ghost sm" data-a="lbload" ${L && L.loading ? 'disabled' : ''}>Refresh</button></div>
    </main>`;
  }
  async function idHash(id) { // a short code for your account, so the leaderboard can find you without sharing your email
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id))); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12); } catch (e) { return ''; }
  }
  async function loadLeaders() {
    S.lb = { loading: true, players: [] }; if (S.screen === 'leaders') render();
    let k = '';
    try {
      const u = S.acct && Acct.user(); if (u && u.id) k = await idHash(u.id);
      let res;
      try { res = await fetch('/.netlify/functions/leaderboard' + (k ? '?me=' + k : ''), { cache: 'no-store' }); }
      catch (e) { throw new Error("Couldn't reach the leaderboard. Check your internet."); }
      if (res.status === 404) throw new Error("The leaderboard isn't switched on for this website yet.");
      let j = null; try { j = await res.json(); } catch (e) { }
      if (!res.ok || !j) throw new Error((j && j.error) || "Couldn't load the leaderboard. Try again in a minute.");
      S.lb = { players: Array.isArray(j.players) ? j.players : [], total: j.total || 0, me: j.me || null, mine: k };
    } catch (e) { S.lb = { error: e.message || String(e), players: [] }; }
    if (S.screen === 'leaders') render();
  }

  // ---------- game screen (kept on screen between updates so the pieces can slide)
  function gameSkeleton() {
    app.innerHTML = `<div class="game">
      <header class="top" id="g-top"></header>
      <div class="table">
        <div class="boardwrap"><div class="board" id="g-board">
          <div class="boardimg" id="g-boardimg"><div class="face front" style="background-image:url(assets/board_mercy.jpg)"></div><div class="face back" style="background-image:url(assets/board_nomercy.jpg)"></div></div>
          <div id="g-tokens"></div><div class="banner" id="g-banner"></div>
        </div></div>
        <aside class="side"><div class="players" id="g-players"></div><div class="log" id="g-log"></div></aside>
      </div>
      <section class="hand" id="g-hand" aria-label="Your cards"></section>
      <div class="overlay" id="g-ov" hidden></div>
    </div>
    <div class="coach" id="g-coach" hidden></div>`;
    S.ovHTML = '';
  }
  function renderGame() {
    const v = S.v; if (!v) return;
    if (!document.getElementById('g-board')) gameSkeleton();
    Snd.mood(v.side || 'mercy');
    const fresh = fxCollect(v); // what just happened, for the sounds and animations
    drawTop(v); drawBoard(v); drawPlayers(v); drawLog(v); drawHand(v); drawOverlay(v); banner(v); drawCoach(v);
    fxRun(v, fresh); turnChime(v);
  }
  function drawTop(v) {
    let t = '';
    if (v.phase === 'vote') t = 'Voting on the side';
    else if (v.phase === 'rps') t = 'Rock paper scissors';
    else if (v.phase === 'turn') { const A = v.players[E.actingIndex(v)]; t = (S.mode !== 'local' && A.id === S.me ? 'Your turn' : esc(A.name) + "'s turn") + (v.actor !== null ? ' · Interrupt' : ''); }
    else if (v.phase === 'over') t = esc(pById(v, v.winner).name) + ' wins!';
    document.getElementById('g-top').innerHTML = `<span class="logo">MERCY</span>${v.side ? `<span class="sidebadge ${v.side}">${E.SIDE_NAME[v.side]} side</span>` : ''}<span class="turntxt">${t}</span>${S.code ? `<span class="roomtag">Room ${esc(S.code)}</span>` : ''}${S.mode === 'tut' ? '<span class="roomtag">Tutorial</span>' : ''}${sndBtn()}<button class="btn ghost sm" data-a="menu">Menu</button>`;
  }

  // ---------- sounds and animations for what just happened (read from the new lines of the game log)
  function fxCollect(v) {
    const fresh = v.log.filter(l => l.n > S.fxLogN);
    if (v.log.length) S.fxLogN = v.log[v.log.length - 1].n;
    if (fresh.length > 8) return []; // you just joined or came back: no replays, just show where everyone is
    for (const l of fresh) {
      if (l.e && l.e.m && l.e.p) S.hops[l.e.p] = Object.assign({ k: l.k }, l.e); // a piece to hop along the board
      if (l.e && l.e.deal) S.handSeen = {}; // new cards: they fly into your hand
    }
    return fresh;
  }
  function fxRun(v, fresh) {
    const lp = v.lastPlay;
    if (lp && lp.n !== S.fxPlayN) { S.fxPlayN = lp.n; if (fresh.length) flyPlayed(lp); }
    for (const l of fresh) fxLine(v, l);
  }
  function flyPlayed(lp) { // the card that was just played flies to the middle of the board
    const board = document.getElementById('g-board'); if (!board || !FX) return;
    let from = S.flyFrom && S.flyFrom.c === lp.c && Date.now() - S.flyFrom.at < 8000 ? S.flyFrom.r : null;
    S.flyFrom = null;
    if (!from) { const t = document.getElementById('tok-' + cssId(lp.p)) || document.getElementById('pl-' + cssId(lp.p)); if (t) from = t.getBoundingClientRect(); }
    FX.flyCard(CARD_IMG(lp.c), from, board.getBoundingClientRect());
    Snd.play('card');
  }
  function sideFlash(side) { Snd.mood(side); Snd.play(side === 'nomercy' ? 'nomercy' : 'mercy'); if (FX) FX.flash(side === 'nomercy' ? 'NO MERCY!' : 'MERCY!', side); }
  function fxLine(v, l) {
    const e = l.e || {};
    if (e.deal) return Snd.play('deal', Math.min(e.deal, 10));
    if (e.side && (l.k === 'mercy' || l.k === 'nomercy')) return sideFlash(e.side); // the vote picked a side
    if (l.k === 'flip') { Snd.play('flip'); setTimeout(() => sideFlash(e.side), 750); return; }
    if (l.k === 'nomercy' && e.card) { Snd.play('nomercy'); if (FX) FX.flash('NO MERCY!', 'nomercy small'); setTimeout(() => Snd.play('prison'), 600); return; } // the card: a smaller flash than the side's
    if (l.k === 'interrupt') { Snd.play('interrupt'); if (FX) FX.flash('INTERRUPT!', 'mercy small'); return; }
    if (l.k === 'swap' || l.k === 'setback' || l.k === 'escape' || l.k === 'revive') return Snd.play(l.k);
    if (e.win) return winFx(e.win);
  }
  function landFx(ev) { // a piece arrives: the sound of the space it landed on
    if (ev.k === 'blue' && !ev.dud) Snd.play('blue');
    else if (ev.k === 'red' && !ev.dud) Snd.play('red');
    else if (ev.k === 'black') Snd.play('black');
    else if (ev.k === 'prison') Snd.play('prison');
    if (ev.lap && FX) { Snd.play('coins', 5); FX.flash('LAP ' + ev.lap + ' DONE!', 'mercy small'); }
  }
  function winFx(id) { // money flies to the winner, then the winner's box opens
    const calm = !FX || FX.calm();
    S.winAt = Date.now() + (calm ? 0 : 2700);
    Snd.play('win');
    if (!calm) setTimeout(() => { const t = document.getElementById('tok-' + cssId(id)); if (t && S.screen === 'game') FX.coinsTo(t.getBoundingClientRect(), COIN_IMGS(), 26); }, 900);
    setTimeout(() => { if (S.screen === 'game' && S.v && S.v.phase === 'over') drawOverlay(S.v); }, Math.max(0, S.winAt - Date.now()) + 40);
  }
  function turnChime(v) { // a little bell when it becomes your turn
    if (S.mode === 'local' || v.phase !== 'turn') return;
    const A = v.players[E.actingIndex(v)], key = v.turnCount + ':' + A.id + ':' + v.actor;
    if (S.turnKey === key) return;
    S.turnKey = key;
    if (A.id === S.me) setTimeout(() => Snd.play('turn'), 500);
  }
  // A piece hops along the board one space at a time, then goes through any portal.
  function hopPath(a, b) { const out = []; let k = a; while (k !== b && out.length < 12) { k = k % 40 + 1; out.push(k); } return out; }
  function startHop(el, ev) {
    if (!FX || FX.calm() || !el.animate) { landFx(ev); return false; }
    if (el._anim) { try { el._anim.cancel(); } catch (e) { } }
    const path = hopPath(ev.a, ev.b); if (!path.length) { landFx(ev); return false; }
    const XY = k => spaceXY(k).map(n => n + '%'), base = 'translate(-50%,-50%)';
    const frames = [{ left: XY(ev.a)[0], top: XY(ev.a)[1], transform: base + ' scale(1)', offset: 0 }];
    path.forEach((s, i) => {
      const [x0, y0] = spaceXY(i ? path[i - 1] : ev.a), [x1, y1] = spaceXY(s), o0 = i / path.length, o1 = (i + 1) / path.length;
      frames.push({ left: (x0 + x1) / 2 + '%', top: (y0 + y1) / 2 + '%', transform: base + ' translateY(-60%) scale(1.18)', offset: (o0 + o1) / 2, easing: 'ease-in' });
      frames.push({ left: XY(s)[0], top: XY(s)[1], transform: base + ' scale(1)', offset: o1, easing: 'ease-out' });
    });
    frames[0].easing = 'ease-out';
    el.style.transition = 'none'; el.dataset.anim = '1'; el.classList.add('hopping');
    path.forEach((s, i) => setTimeout(() => Snd.play('hop', i), (i + 1) * HOP_MS - 20));
    const a = el._anim = el.animate(frames, { duration: HOP_MS * path.length, fill: 'forwards' });
    a.onfinish = () => {
      landFx(ev);
      if (ev.c === ev.b) return settle(el);
      const glow = { blue: 'drop-shadow(0 0 14px #58b3ff)', red: 'drop-shadow(0 0 14px #ff6159)', black: 'drop-shadow(0 0 14px #000) brightness(.4)' }[ev.k] || 'none';
      const [bx, by] = XY(ev.b), [cx, cy] = XY(ev.c);
      const b = el._anim = el.animate([
        { left: bx, top: by, transform: base + ' scale(1) rotate(0deg)', filter: 'none' },
        { left: bx, top: by, transform: base + ' scale(.05) rotate(200deg)', filter: glow, offset: 0.42 },
        { left: cx, top: cy, transform: base + ' scale(.05) rotate(200deg)', filter: glow, offset: 0.52 },
        { left: cx, top: cy, transform: base + ' scale(1.3) rotate(360deg)', filter: glow, offset: 0.82 },
        { left: cx, top: cy, transform: base + ' scale(1) rotate(360deg)', filter: 'none' }
      ], { duration: 800, fill: 'forwards' });
      b.onfinish = () => settle(el);
    };
    return true;
  }
  function settle(el) { // the hop is over: back to the normal place on the space (next to any other pieces there)
    const a = el._anim; el._anim = null;
    delete el.dataset.anim; el.classList.remove('hopping');
    if (S.v && document.contains(el)) drawBoard(S.v);
    if (a) { try { a.cancel(); } catch (e) { } }
    requestAnimationFrame(() => { el.style.transition = ''; });
  }
  function drawBoard(v) {
    document.getElementById('g-boardimg').classList.toggle('flipped', v.side === 'nomercy');
    const wrap = document.getElementById('g-tokens'), groups = {};
    v.players.forEach(p => { (groups[p.pos] = groups[p.pos] || []).push(p.id); });
    const nowId = v.phase === 'turn' ? v.players[E.actingIndex(v)].id : null;
    const keep = new Set();
    for (const p of v.players) {
      const id = 'tok-' + cssId(p.id); keep.add(id);
      let el = document.getElementById(id);
      if (!el) { el = document.createElement('img'); el.className = 'tok'; el.id = id; el.alt = ''; wrap.appendChild(el); }
      if (el.getAttribute('src') !== PIECE_IMG(p.piece)) el.src = PIECE_IMG(p.piece);
      el.classList.toggle('now', p.id === nowId);
      el.title = p.name + ' · space ' + p.pos;
      const hop = S.hops[p.id];
      if (hop) { delete S.hops[p.id]; if (startHop(el, hop)) continue; }
      if (el.dataset.anim) continue; // still hopping: it settles when it lands
      el.classList.toggle('jail', p.prison > 0);
      const g = groups[p.pos], k = g.indexOf(p.id), m = g.length, [x, y] = spaceXY(p.pos), [cw, ch] = cellSize(p.pos);
      const tk = m <= 2 ? 6.6 : m <= 4 ? 5.6 : m <= 6 ? 4.9 : 4.3;               // piece size, % of the board
      const cols = Math.min(m, Math.ceil(Math.sqrt(m * cw / ch))), rows = Math.ceil(m / cols);
      const sx = cols > 1 ? Math.min(3.7, (cw - tk * 0.6) / (cols - 1)) : 0, sy = rows > 1 ? Math.min(3.7, (ch - tk * 0.6) / (rows - 1)) : 0;
      el.style.left = (x + (k % cols - (cols - 1) / 2) * sx) + '%';
      el.style.top = (y + (Math.floor(k / cols) - (rows - 1) / 2) * sy) + '%';
      el.style.width = el.style.height = tk + '%';
    }
    for (const el of Array.from(wrap.children)) if (!keep.has(el.id)) el.remove();
  }
  function statusLine(p) { return 'Space ' + p.pos + ' · Lap ' + p.laps + ' of 3 · ' + cardsOf(p) + (cardsOf(p) === 1 ? ' card' : ' cards') + (p.prison ? ' · In Prison (' + p.prison + ' turn' + (p.prison > 1 ? 's' : '') + ' left)' : ''); }
  function drawPlayers(v) {
    const nowId = v.phase === 'turn' ? v.players[E.actingIndex(v)].id : null;
    document.getElementById('g-players').innerHTML = v.players.map(p => `<div class="pl ${p.id === nowId ? 'now' : ''} ${S.away[p.id] ? 'away' : ''}" id="pl-${cssId(p.id)}">
      <span class="plav">${avHTML(p)}${AV[p.av] ? `<img class="mini" src="${PIECE_IMG(p.piece)}" alt="${esc(E.PIECE_NAME[p.piece])}" title="${esc(E.PIECE_NAME[p.piece])}">` : ''}</span>
      <div><div class="pn">${esc(p.name)}${S.mode !== 'local' ? ' ' + badgeOf(p) : ''}${S.mode !== 'local' && p.id === S.me ? ' <em>(you)</em>' : ''}${S.away[p.id] ? ' <em>(left)</em>' : ''}</div>
      <div class="pm"><span>Space ${p.pos}</span><span class="laps" title="${p.laps} of 3 laps" aria-label="${p.laps} of 3 laps">${[0, 1, 2].map(k => `<i class="${k < p.laps ? 'on' : ''}"></i>`).join('')}</span><span>${cardsOf(p)} card${cardsOf(p) === 1 ? '' : 's'}</span>${p.prison ? `<span class="pr">Prison · ${p.prison}</span>` : ''}</div></div></div>`).join('');
  }
  function drawLog(v) {
    document.getElementById('g-log').innerHTML = '<h3>What happened</h3><ol>' + v.log.slice(-8).reverse().map(l => `<li class="k-${esc(l.k)}">${esc(l.t)}</li>`).join('') + '</ol>';
  }
  let bannerT = 0;
  function banner(v) {
    const last = v.log[v.log.length - 1]; if (!last || last.n === S.lastLogN) return;
    const fresh = v.log.filter(l => l.n > S.lastLogN).slice(-2);
    S.lastLogN = last.n;
    const b = document.getElementById('g-banner'); if (!b) return;
    b.textContent = fresh.map(l => l.t).join(' ');
    b.classList.add('show'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('show'), 4200);
  }
  function drawHand(v) {
    const el = document.getElementById('g-hand'), sc = el.querySelector('.cards'), left = sc ? sc.scrollLeft : 0;
    el.innerHTML = '<div class="handin">' + handHTML(v) + '</div>';
    const sc2 = el.querySelector('.cards'); if (sc2) sc2.scrollLeft = left;
  }
  function sortHand(h) { return h.slice().sort((a, b) => ORDER.indexOf(E.CARD[a].kind) - ORDER.indexOf(E.CARD[b].kind) || (a < b ? -1 : 1)); }
  function handHTML(v) {
    if (v.phase === 'vote') return '<p class="prompt">Choosing which side of the board faces up…</p>';
    if (v.phase === 'rps') return '<p class="prompt">Rock paper scissors…</p>';
    if (v.phase === 'over') return '<p class="prompt">Game over.</p>';
    if (v.phase !== 'turn') return '';
    const A = v.players[E.actingIndex(v)];
    if (S.mode === 'local') {
      if (S.intWho && !S.unlocked) return curtainHTML(pById(v, S.intWho), true, A);
      if (!S.unlocked) return curtainHTML(A, false);
      if (S.intWho && S.unlocked === S.intWho && A.id !== S.intWho) return intConfirmHTML(v, pById(v, S.intWho), A);
    }
    const viewer = S.mode === 'local' ? S.unlocked : S.me, P = pById(v, viewer);
    if (!P) return '<p class="prompt">You are watching this game.</p>';
    const o = E.options(v, viewer), mine = o.act;
    let prompt;
    if (S.pend) prompt = 'Sending…';
    else if (mine && A.prison > 0) prompt = `You're in Prison (${A.prison} turn${A.prison > 1 ? 's' : ''} left).<small>${Object.keys(o.cards).length ? 'Play Escape or Revive to get out now, or miss this turn.' : 'You miss this turn.'}</small>`;
    else if (mine && v.actor !== null) prompt = `Your Interrupt turn: play a card.<small>Then it goes back to ${esc(v.players[v.interruptOf].name)}.</small>`;
    else if (mine) prompt = `${S.mode === 'local' ? esc(P.name) + ', your turn' : 'Your turn'}: tap a card, then play it.<small>${statusLine(P)}</small>`;
    else prompt = `${esc(A.name)}'s turn${v.actor !== null ? ' (Interrupt)' : ''}${A.prison ? ', in Prison' : ''}.<small>${o.interrupt ? 'You can Interrupt right now!' : 'Tap your cards to read them.'}</small>`;
    const hand = sortHand(P.hand);
    // cards you didn't have a moment ago slide into your hand
    const seen = S.handSeen[viewer]; let k = 0;
    const isNew = c => seen && !seen.has(c);
    S.handSeen[viewer] = new Set(hand);
    const want = S.mode === 'tut' ? Tut.want(S.st) : null;
    const pick = want && want.play ? hand.find(c => E.CARD[c].kind === want.play) : null; // the card Coach Hoot wants you to play
    let h = `<p class="prompt">${prompt}</p>`;
    if (S.away[A.id] && S.mode === 'host' && !S.mm && !mine) h +=`<div class="actbar"><div class="cinfo"><b>${esc(A.name)} left the room</b><span>Play for them until they come back.</span></div><button class="btn gold sm" data-a="playfor">Play for ${esc(A.name)}</button></div>`;
    h += `<div class="cards" role="list">${hand.map(c => `<button class="card ${S.sel === c ? 'sel' : ''} ${mine && !o.cards[c] ? 'dim' : ''} ${c === pick && S.sel !== c ? 'tutpick' : ''} ${isNew(c) || !seen ? 'dealt' : ''}" ${isNew(c) || !seen ? `style="animation-delay:${Math.min(700, (k++) * 45)}ms"` : ''} data-a="card" data-c="${c}" role="listitem" aria-label="${esc(KNAME(c))} card"><img src="${CARD_IMG(c)}" alt=""></button>`).join('')}</div>`;
    if (S.sel && P.hand.indexOf(S.sel) >= 0) {
      const K = E.KIND[E.CARD[S.sel].kind], oc = mine ? o.cards[S.sel] : null;
      h += `<div class="actbar"><div class="cinfo"><b>${esc(K.name)}</b><span>${esc(K.text)}</span>${oc && oc.note ? `<em>${esc(oc.note)}</em>` : ''}${mine && !oc ? '<em>You can only play Escape or Revive while in Prison.</em>' : ''}</div>`;
      if (oc && oc.target) h += `<div class="tg"><span>Choose a player:</span>${v.players.filter(q => q.id !== viewer).map(q => `<button class="chip ${S.tgt === q.id ? 'on' : ''} ${want && want.target === q.id && S.tgt !== q.id ? 'tutpulse' : ''}" data-a="tgt" data-id="${esc(q.id)}">${avHTML(q, 'chipav')}${esc(q.name)}</button>`).join('')}</div>`;
      if (oc) h += `<button class="btn gold ${want && S.sel === pick && (!oc.target || S.tgt) ? 'tutpulse' : ''}" data-a="play" ${oc.target && !S.tgt ? 'disabled' : ''}>Play ${esc(K.name)}${oc.target && S.tgt ? ' on ' + esc(pById(v, S.tgt).name) : ''}</button>`;
      h += '<button class="btn ghost" data-a="unsel">Close</button></div>';
    }
    const extra = [];
    if (mine && A.prison > 0 && S.mode !== 'tut') extra.push('<button class="btn ghost" data-a="skip">Miss this turn</button>');
    if (S.mode !== 'local' && o.interrupt) extra.push(`<button class="btn red ${S.mode === 'tut' && Tut.step(S.st) && Tut.step(S.st).need === 'interrupt' ? 'tutpulse' : ''}" data-a="interrupt">Interrupt!</button>`);
    if (S.mode === 'local' && mine && v.actor === null) extra.push('<button class="btn ghost sm" data-a="intpick">Someone wants to Interrupt</button>');
    if (extra.length) h += '<div class="row" style="margin:0">' + extra.join('') + '</div>';
    return h;
  }
  function curtainHTML(P, forInt, A) {
    return `<div class="curtain"><img class="ctok" src="${PIECE_IMG(P.piece)}" alt="">
      <div class="ctxt"><b>Pass to ${esc(P.name)}${forInt ? ' to Interrupt' : ''}</b><span>${forInt ? 'Only ' + esc(P.name) + ' should look. ' + esc(A.name) + ' waits.' : statusLine(P)}</span></div>
      <button class="btn gold" data-a="unlock" data-id="${esc(P.id)}">I'm ${esc(P.name)}: show my cards</button>
      ${forInt ? '<button class="btn ghost" data-a="intcancel">Cancel</button>' : '<button class="btn ghost sm" data-a="intpick">Someone wants to Interrupt</button>'}</div>`;
  }
  function intConfirmHTML(v, I, A) {
    const can = E.canInterrupt(v, I.id);
    return `<div class="curtain"><img class="ctok" src="${PIECE_IMG(I.piece)}" alt="">
      <div class="ctxt"><b>${esc(I.name)}: Interrupt ${esc(A.name)}'s turn?</b><span>${can ? "You play your Interrupt card, then take your turn right away. After that it goes back to " + esc(A.name) + '.' : "You can't Interrupt right now: you need an Interrupt card and at least one other card, and you can't be in Prison."}</span></div>
      ${can ? '<button class="btn red" data-a="intgo">Interrupt!</button>' : ''}<button class="btn ghost" data-a="intcancel">${can ? 'Cancel' : 'Back'}</button></div>`;
  }
  function drawOverlay(v) {
    const ov = document.getElementById('g-ov'); if (!ov) return;
    let h = '';
    if (S.rules) h = rulesHTML();
    else if (S.menu) h = menuHTML();
    else if (S.intPick && v.phase === 'turn') h = intPickHTML(v);
    else if (S.mode === 'tut' && v.phase === 'vote' && S.st.tut === 0) h = tutIntroHTML();
    else if (v.phase === 'vote') h = voteHTML(v);
    else if (v.phase === 'rps' && v.rps) h = rpsHTML(v);
    else if (v.phase === 'over' && Date.now() >= S.winAt) h = winHTML(v); // (after the money has flown to the winner)
    if (!h) { ov.hidden = true; ov.innerHTML = ''; S.ovHTML = ''; return; }
    if (h === S.ovHTML && !ov.hidden) return; // nothing changed: keep it as it is (and keep its animations going)
    ov.hidden = false; ov.innerHTML = h; S.ovHTML = h;
    if (v.phase === 'over' && !S.rules && !S.menu) winShown(v, ov);
  }
  function winShown(v, ov) { // the first time the winner's box opens: coins fall, your points count up, and maybe Level up!
    const key = v.gid || ('g' + v.logN);
    if (S.rainKey !== key) { S.rainKey = key; if (FX) FX.coinRain(ov.querySelector('.ovbox'), COIN_IMGS()); }
    const n = S.rankNote && S.rankNote.gid === v.gid ? S.rankNote : null;
    if (n && S.lvlShown !== v.gid) {
      S.lvlShown = v.gid;
      const d = n.after - n.before;
      if (FX) FX.countUp(document.getElementById('rk-pts'), 0, Math.abs(d), 900, x => (d >= 0 ? '+' : '−') + x + ' points');
      if (Rank.level(n.after) !== Rank.level(n.before)) setTimeout(() => showLevelFx(n), 1100);
    }
  }
  function showLevelFx(n) {
    if (!FX) return;
    const L0 = Rank.level(n.before), L1 = Rank.level(n.after), up = L1 > L0;
    Snd.play(up ? 'levelup' : 'leveldown');
    return FX.level({ up, from: L0, to: L1, tierFrom: tier(L0), tierTo: tier(L1), tierToName: tierName(L1), badgeFrom: badge(n.before, true), badgeTo: badge(n.after, true),
      points: n.after - n.before, bar0: up ? 0 : 100, bar1: Math.max(4, Math.round(100 * Rank.toNext(n.after))) });
  }
  function menuHTML() {
    if (S.confirmLeave) return `<div class="ovbox menu"><h2>${S.mode === 'tut' ? 'Leave the tutorial?' : 'Leave the game?'}</h2><p>${S.mode === 'tut' ? 'You can start it again any time from How to play.' : S.mode === 'local' || S.mode === 'bots' ? 'Your game is saved on this device. You can continue it from the home screen.' : S.mode === 'host' ? 'You are the host: leaving closes the room for everyone.' : 'You can rejoin with the same code while the room is open.'}</p><button class="btn red" data-a="leavego">Leave</button><button class="btn ghost" data-a="closeov">Stay</button></div>`;
    return `<div class="ovbox menu"><h2>Menu</h2>
      <div class="toggles"><button class="btn ghost" data-a="music" aria-pressed="${Snd.music()}">Music: ${Snd.music() ? 'On' : 'Off'}</button><button class="btn ghost" data-a="sfx" aria-pressed="${Snd.sfx()}">Sounds: ${Snd.sfx() ? 'On' : 'Off'}</button></div>
      <button class="btn ghost" data-a="rules">How to play</button><button class="btn ghost" data-a="leave">Leave the ${S.mode === 'tut' ? 'tutorial' : 'game'}</button><button class="btn gold" data-a="closeov">Back to the game</button></div>`;
  }
  function tutIntroHTML() {
    const s = Tut.step(S.st);
    return `<div class="ovbox tutintro">${avHTML(COACH, 'xl')}<h2>Welcome to MERCY!</h2><p>${esc(s.say)}</p>
      <div class="menu"><button class="btn gold" data-a="tutnext">${esc(s.btn || 'Next')}</button><button class="btn ghost" data-a="leavego">Not now</button></div></div>`;
  }
  function coachLine() { const s = S.mode === 'tut' && Tut.step(S.st); return s ? `<div class="coachline">${avHTML(COACH, 's')}<p><b>Coach Hoot:</b> ${esc(s.say)}</p></div>` : ''; }
  function drawCoach(v) { // the tutorial's speech bubble
    const c = document.getElementById('g-coach'); if (!c) return;
    const s = S.mode === 'tut' && S.st ? Tut.step(S.st) : null;
    if (!s || S.rules || S.menu || v.phase === 'vote' || v.phase === 'rps' || Date.now() < S.tutWait) { c.hidden = true; c.innerHTML = ''; return; }
    const btns = s.need === 'next' ? `<button class="btn gold sm" data-a="tutnext">${esc(s.btn || 'Next')}</button>`
      : s.need === 'done' ? '<button class="btn gold sm" data-a="tutkeep">Keep playing</button><button class="btn ghost sm" data-a="tutend">Finish</button>' : '';
    const html = `${avHTML(COACH, 'm')}<div class="cbody"><b>Coach Hoot <span class="cstep">${S.st.tut + 1} of ${Tut.STEPS.length}</span></b><p>${esc(s.say)}</p>${btns ? `<div class="row">${btns}</div>` : `<p class="chint">👉 ${esc(s.hint || '')}</p>`}</div>`;
    const top = document.getElementById('g-top'); if (top) c.style.top = Math.round(top.getBoundingClientRect().bottom + 8) + 'px'; // just under the top bar
    if (c.hidden || c.dataset.step !== String(S.st.tut)) { c.innerHTML = html; c.dataset.step = String(S.st.tut); c.hidden = false; c.classList.remove('cin'); void c.offsetWidth; c.classList.add('cin'); }
  }
  function intPickHTML(v) {
    const A = v.players[E.actingIndex(v)];
    return `<div class="ovbox"><h2>Who wants to Interrupt?</h2><p>Interrupt ${esc(A.name)}'s turn before they play. Pick your name, then you'll check your cards.</p>
      <div class="pick">${v.players.filter(p => p.id !== A.id).map(p => `<button class="chip" data-a="intwho" data-id="${esc(p.id)}"><img src="${PIECE_IMG(p.piece)}" alt="">${esc(p.name)}</button>`).join('')}</div>
      <button class="btn ghost" data-a="closeov">Cancel</button></div>`;
  }
  function voteHTML(v) {
    const local = S.mode === 'local', me = local ? null : pById(v, S.me), voted = !!(me && me.vote);
    const btn = (s, small) => `<button class="sidebtn ${s} ${S.mode === 'tut' && s === 'mercy' ? 'tutpulse' : ''}" data-a="vote" data-s="${s}" ${voted || (S.mode === 'tut' && s === 'nomercy') ? 'disabled' : ''}><span class="thumb" style="background-image:url(assets/board_${s}.jpg)"></span><b>${E.SIDE_NAME[s]} side</b><small>${small}</small></button>`;
    return `<div class="ovbox">${coachLine()}<h2>Which side faces up?</h2>
      <p>${local ? 'Vote out loud with a show of hands. If it’s a tie, play rock paper scissors, then tap the side that won.' : voted ? 'Thanks! Waiting for everyone to vote. A tie is decided by rock paper scissors.' : 'Everyone votes. A tie is decided by rock paper scissors.'}</p>
      <div class="sides">${btn('mercy', 'Gold. More number cards and helpful cards.')}${btn('nomercy', 'Red. Fewer number cards and lots of attacks.')}</div>
      ${local ? '' : `<ul class="vlist">${v.players.map(p => `<li>${avHTML(p, 'xs')}<span>${esc(p.name)}</span><b>${p.vote ? E.SIDE_NAME[p.vote] : '…'}</b></li>`).join('')}</ul>`}
      ${S.mode === 'host' && v.players.some(p => p.vote) && v.players.some(p => !p.vote) ? '<button class="btn ghost sm" data-a="forcevotes">Count the votes that are in</button>' : ''}</div>`;
  }
  function rpsHTML(v) {
    const r = v.rps, local = S.mode === 'local';
    const left = local ? (r.cards ? r.cards.length : 0) : r.left;
    const title = r.ctx === 'first' ? 'Who goes first?' : r.ctx === 'vote' ? 'The vote is a tie: the winner’s vote decides' : left + ' left-over card' + (left > 1 ? 's' : '') + ' to give out';
    const parts = r.parts.map(id => pById(v, id));
    if (local) {
      const need = r.ctx === 'leftover' ? left : 1;
      return `<div class="ovbox"><h2>Rock paper scissors</h2><p class="ctx">${esc(title)}</p>
        <p>${need === 1 ? 'Play rock paper scissors for real, then tap the winner.' : `Play rock paper scissors for real until you have ${need} winners. Each winner gets one card.`}</p>
        <div class="pick">${parts.map(p => `<button class="chip ${S.rpsSel.indexOf(p.id) >= 0 ? 'on' : ''}" data-a="rpssel" data-id="${esc(p.id)}"><img src="${PIECE_IMG(p.piece)}" alt="">${esc(p.name)}</button>`).join('')}</div>
        <button class="btn gold" data-a="rpsdone" ${S.rpsSel.length !== need ? 'disabled' : ''}>${need === 1 ? 'That’s the winner' : 'These ' + need + ' won'}</button></div>`;
    }
    const mine = r.picks[S.me], inIt = r.parts.indexOf(S.me) >= 0;
    const last = v.rpsLast && v.rpsLast.ctx === r.ctx && v.rpsLast.round === r.round - 1 ? v.rpsLast : null;
    let lastH = '';
    if (last) lastH = `<p class="last">${last.winners.length ? 'Last round: ' + last.winners.map(id => esc(pById(v, id).name)).join(', ') + (last.winners.length > 1 ? ' won' : ' won') + '.' : 'Last round was a tie. Go again!'}</p><ul class="vlist">${Object.keys(last.picks).map(id => `<li><img src="${PIECE_IMG(pById(v, id).piece)}" alt=""><span>${esc(pById(v, id).name)}</span><b>${SHAPE[last.picks[id]]}</b></li>`).join('')}</ul>`;
    return `<div class="ovbox">${coachLine()}<h2>Rock paper scissors</h2><p class="ctx">${esc(title)}${r.round > 1 ? ' · round ' + r.round : ''}</p>${lastH}
      ${inIt ? (mine ? `<p>You picked <b>${SHAPE[mine]}</b>. Waiting for the others…</p>` : `<div class="rpsbtns">${['rock', 'paper', 'scissors'].map(s => `<button class="rps" data-a="rps" data-s="${s}">${rpsIcon(s)}<span>${SHAPE[s]}</span></button>`).join('')}</div>`) : '<p>You are not in this round. Waiting…</p>'}
      <ul class="vlist">${parts.map(p => `<li><img src="${PIECE_IMG(p.piece)}" alt=""><span>${esc(p.name)}</span><b>${r.picks[p.id] ? 'Ready' : '…'}</b></li>`).join('')}</ul>
      ${S.mode === 'host' ? '<button class="btn ghost sm" data-a="rpsauto">Pick at random for anyone who left</button>' : ''}</div>`;
  }
  function winHTML(v) {
    const w = pById(v, v.winner);
    const n = S.rankNote && S.rankNote.gid === v.gid ? S.rankNote : null;
    let rk = '';
    if (n) {
      const L0 = Rank.level(n.before), L1 = Rank.level(n.after), d = n.after - n.before;
      rk = `<div class="rankres">${badge(n.after)}<span>Level ${L1} · ${tierName(L1)}</span><b class="${d >= 0 ? 'up' : 'down'}" id="rk-pts">${d >= 0 ? '+' : '−'}${Math.abs(d)} points</b>${L1 > L0 ? '<em>Level up!</em>' : L1 < L0 ? '<em class="dn">Level down</em>' : ''}</div>
        <div class="mmbar rkbar" aria-hidden="true"><i style="width:${(100 * Rank.toNext(n.after)).toFixed(1)}%"></i></div>`;
    } else if (!S.acct && S.acctOK && S.mode !== 'local') rk = '<p class="small">Sign in on the home screen to save your level.</p>';
    const online = S.mode === 'host' || S.mode === 'client', left = Math.max(0, Math.ceil((S.backAt - Date.now()) / 1000));
    let again = '', back = '';
    if (online) {
      const ag = v.again || {}, here = v.players.filter(p => !S.away[p.id]), people = here.filter(p => !p.bot), mine = !!ag[S.me];
      if (here.length >= 2 && people.some(p => p.id === S.me)) {
        again = `<button class="btn gold" data-a="rematch" ${mine ? 'disabled' : ''}>${mine ? 'Waiting for the others…' : 'Rematch'}</button>`;
        if (people.length > 1) again += `<ul class="vlist ready">${people.map(p => `<li class="${ag[p.id] ? 'on' : ''}">${avHTML(p, 'xs')}<span>${esc(p.name)}</span><b>${ag[p.id] ? 'Ready!' : '…'}</b></li>`).join('')}</ul>`;
      }
      back = S.mm ? `<p class="small backin">Back to Play the World in <b id="back-in">${left}</b>… When everyone taps Rematch, you play again together.</p><button class="btn ghost" data-a="backmatch">Find a new match now</button>`
        : S.mode === 'host' ? '<button class="btn ghost" data-a="backroom">Back to the room</button>' : '<p class="small backin">When everyone taps Rematch you play again. Or wait for the host to go back to the room.</p>';
    }
    const big = AV[w.av] ? `<div class="wpic">${avHTML(w, 'xl')}<img class="wmini" src="${PIECE_IMG(w.piece)}" alt=""></div>` : `<img class="wtok" src="${PIECE_IMG(w.piece)}" alt="">`;
    return `<div class="ovbox win">${big}<h2>${esc(w.name)} wins!</h2><p>Past space 40 three times.</p>${rk}
      <div class="menu">${online ? again + back : `<button class="btn gold" data-a="again">${S.mode === 'bots' ? 'Rematch' : 'Play again'}</button>`}<button class="btn ghost" data-a="leavego">${S.mode === 'local' || S.mode === 'bots' ? 'Home' : 'Leave'}</button></div></div>`;
  }
  function rulesHTML() {
    const rows = ['swap', 'escape', 'revive', 'no_mercy', 'setback', 'interrupt', 'flip'].map(k => `<tr><td>${E.KIND[k].name}</td><td>${esc(E.KIND[k].text)}</td></tr>`).join('');
    return `<div class="ovbox rules"><h2>How to play MERCY</h2>
      <p><b>Win:</b> be the first to go past space 40 three times. The board is a loop: after 40 you keep going from START (space 1).</p>
      <h3>Setup</h3><ul><li>Vote on which side of the board faces up. A tie is decided by rock paper scissors.</li><li>Everyone starts on START.</li><li>The deck that matches the side is shuffled and shared out evenly. Rock paper scissors decides who gets any left-over cards.</li><li>Rock paper scissors decides who goes first. Turns then go round in order.</li></ul>
      <h3>Your turn</h3><ul><li>Play one card. A <b>number card</b> moves you forward that many spaces, then you do what the space says. A <b>special card</b> does what it says.</li><li>A space only works when you land on it with a number card.</li><li>When someone is out of cards, the played cards are shuffled and shared out again to everyone (rock paper scissors for left-overs).</li></ul>
      <h3>The spaces</h3><table><tr><td>START</td><td>Everyone starts here, on space 1.</td></tr><tr><td>Safe</td><td>Nothing happens.</td></tr><tr><td>Prison</td><td>Miss your next 5 turns. Play Escape on your turn to leave right away.</td></tr><tr><td>Blue Portal</td><td>Teleport forward to the next Blue Portal. The last one does nothing.</td></tr><tr><td>Red Portal</td><td>Go back to the previous Red Portal. The first one does nothing.</td></tr><tr><td>Black Portal</td><td>Go back to START. That doesn't count as a lap.</td></tr></table>
      <h3>Special cards</h3><table>${rows}</table>
      <ul><li><b>No Mercy:</b> the player goes to the closest Prison behind them, or the first Prison on the board if there isn't one behind them.</li><li><b>Setback:</b> nobody can be moved back past START.</li><li><b>Revive:</b> cancels the last bad thing that happened to you since your previous turn: a Setback, No Mercy, Prison, a Red or Black Portal, or a Swap that moved you back.</li><li><b>Interrupt:</b> online, an Interrupt button appears on your screen during someone else's turn. On one device, tap “Someone wants to Interrupt” before that player plays.</li><li><b>Flip:</b> everyone keeps their space and laps, hands back their cards, and the other side's deck is shared out.</li></ul>
      <h3>The two sides</h3><p>On the gold <b>Mercy</b> side you play with the Show Mercy deck (more number cards and helpful cards). On the red <b>No Mercy</b> side you play with the Show No Mercy deck (fewer number cards, lots of attacks).</p>
      <button class="btn gold wide" data-a="closerules">Got it</button></div>`;
  }

  // ---------- clicks and typing
  function freshGame() { return { fxLogN: 0, fxPlayN: 0, flyFrom: null, hops: {}, handSeen: {}, winAt: 0, lastLogN: 0, turnKey: null, ovHTML: '' }; }
  const H = {
    home: () => { S.screen = 'home'; render(); },
    'go-learn': () => { S.screen = 'learn'; render(); },
    'go-leaders': () => { S.screen = 'leaders'; render(); loadLeaders(); },
    lbload: () => loadLeaders(),
    mute: () => { const on = Snd.toggleMute(); if (S.screen === 'game') { drawTop(S.v); if (S.menu) { S.ovHTML = ''; drawOverlay(S.v); } } else render(); toast(on ? 'Sound on' : 'Sound off', 1500); },
    music: () => { Snd.setMusic(!Snd.music()); S.ovHTML = ''; renderGame(); },
    sfx: () => { Snd.setSfx(!Snd.sfx()); S.ovHTML = ''; renderGame(); },
    avpick: () => { readOnline(); S.avDraft = { av: S.myAv, col: S.myCol }; S.avOpen = true; render(); },
    avset: b => { S.avDraft.av = b.dataset.k; Snd.play('select'); render(); },
    colset: b => { S.avDraft.col = b.dataset.k; Snd.play('select'); render(); },
    avclose: () => { S.avOpen = false; render(); },
    avsave: () => {
      S.myAv = S.avDraft.av; S.myCol = S.avDraft.col; S.avOpen = false; savePrefs();
      if (S.acct) { S.acct.mercy.av = S.myAv; S.acct.mercy.col = S.myCol; acctSave(); }
      render(); toast('Picture saved.', 1800);
    },
    tutstart: () => {
      readOnline(); teardown();
      const st = Tut.newGame({ name: S.myName || 'Player', piece: S.myPiece }, seed());
      Object.assign(st.players[0], { av: S.myAv, col: S.myCol }); Object.assign(st.players[1], { av: COACH.av, col: COACH.col });
      Object.assign(S, freshGame(), { mode: 'tut', st, me: Tut.ME, v: E.view(st, Tut.ME), screen: 'game', rules: false, tutWait: 0 });
      render();
    },
    tutnext: () => { // Coach Hoot's turn, or just the next step
      const st = S.st; if (S.mode !== 'tut') return;
      const s = Tut.step(st); if (!s || s.need !== 'next') return;
      const m = Tut.coachMove(st);
      if (m) { const r = E.apply(st, Tut.COACH, m); if (!r.ok) toast(r.error); S.tutWait = Date.now() + (m.card && E.CARD[m.card].kind === 'flip' ? 2600 : 1700); }
      st.tut++;
      changed();
      if (S.tutWait > Date.now()) setTimeout(() => { if (S.mode === 'tut' && S.screen === 'game') drawCoach(S.v); }, S.tutWait - Date.now() + 20);
    },
    tutkeep: () => { // keep playing this game against the coach, as an Easy robot
      const st = S.st; if (S.mode !== 'tut') return;
      S.tutDone = true; savePrefs();
      st.mode = 'bots'; st.botLevel = 'easy'; st.players[1].bot = true; delete st.tut;
      S.mode = 'bots'; S.tutWait = 0; toast('Keep going! Coach Hoot now plays as an Easy robot.', 3500);
      changed();
    },
    tutend: () => { S.tutDone = true; savePrefs(); goHome(); toast("Nice work! You're ready to play MERCY.", 3500); },
    rematch: () => act({ t: 'again', r: myPoints() }),
    'go-local': () => { S.screen = 'local'; render(); },
    'go-online': () => { S.screen = 'online'; render(); },
    'go-bots': () => { S.screen = 'bots'; render(); },
    'go-match': () => { S.screen = 'match'; render(); },
    botsminus: () => { readOnline(); S.bots = Math.max(1, S.bots - 1); savePrefs(); render(); },
    botsplus: () => { readOnline(); S.bots = Math.min(9, S.bots + 1); savePrefs(); render(); },
    mmminus: () => { readOnline(); S.mmSize = Math.max(2, S.mmSize - 1); savePrefs(); render(); },
    mmplus: () => { readOnline(); S.mmSize = Math.min(10, S.mmSize + 1); savePrefs(); render(); },
    startbots: () => {
      readOnline();
      const st = E.newGame('bots', seed()); st.human = 'U'; st.botLevel = S.botLevel;
      E.addPlayer(st, { id: 'U', name: S.myName || 'Player', piece: S.myPiece }); Object.assign(st.players[0], { r: myPoints(), av: S.myAv, col: S.myCol });
      Bots.names(S.bots, [st.players[0].name]).forEach((nm, i) => { E.addPlayer(st, { id: 'B' + (i + 1), name: nm }); Object.assign(st.players[i + 1], { r: Bots.RATING[S.botLevel], bot: true, av: 'robot', col: anyOf(COLS) }); });
      const r = E.apply(st, 'U', { t: 'start' }); if (!r.ok) return toast(r.error);
      st.gid = Net.newId();
      Object.assign(S, freshGame(), { mode: 'bots', st, me: 'U', v: E.view(st, 'U'), screen: 'game', botIntKey: null });
      store.set('mercy-local', st); render(); rankWatch(S.v); botKick();
    },
    findmatch: () => findMatch(),
    botlevel: b => { readOnline(); S.botLevel = b.dataset.l; savePrefs(); render(); },
    rbminus: () => { const v = S.st; setRobots(Math.max(0, nBots(v) - 1), v.botLevel || S.botLevel); },
    rbplus: () => { const v = S.st; setRobots(nBots(v) + 1, v.botLevel || S.botLevel); },
    rblevel: b => { S.botLevel = b.dataset.l; savePrefs(); setRobots(nBots(S.st), b.dataset.l); },
    backroom: () => backToRoom(),
    backmatch: () => backToMatch(),
    'go-account': () => { S.acctMsg = ''; if (!S.acct && S.acctView === 'check') S.acctView = 'signin'; S.screen = 'account'; render(); },
    acview: b => { readAcct(); S.acctView = b.dataset.v; S.acctMsg = ''; render(); },
    acin: () => acctDo(async f => {
      if (!f.email || !f.pass) throw new Error('Type your email and password.');
      await Acct.signIn(f.email, f.pass); signedIn('Signed in. Your level is saved online now.');
    }),
    acup: () => acctDo(async f => {
      if (!f.name) throw new Error('Type your name.'); if (!f.email) throw new Error('Type your email.');
      if (f.pass.length < 8) throw new Error('Pick a password with at least 8 letters or numbers.');
      const r = await Acct.signUp(f.email, f.pass, f.name);
      if (r === 'in') signedIn('Your account is ready.'); else { S.acctView = 'check'; S.acctEmail = f.email; }
    }),
    acforgot: () => acctDo(async f => {
      if (!f.email) throw new Error('Type your email.');
      await Acct.forgot(f.email); S.acctMsg = 'Done. Check your email for the link.';
    }),
    acnewpass: () => acctDo(async f => {
      if (f.pass.length < 8) throw new Error('Pick a password with at least 8 letters or numbers.');
      await Acct.setPassword(f.pass); S.acctView = 'signin'; signedIn('Your new password is saved.');
    }),
    acgoogle: () => Acct.signInWithGoogle(),
    acname: () => acctDo(async f => {
      if (!f.name) throw new Error('Type your name.');
      const u = await Acct.save({ full_name: f.name }); S.acct = acctFrom(u); S.myName = S.acct.name; savePrefs(); S.acctMsg = 'Name saved.';
    }),
    acout: () => acctDo(async () => { await Acct.signOut(); S.acct = null; S.acctView = 'signin'; S.screen = 'home'; toast('Signed out.'); }),
    mmcancel: () => { teardown(); S.screen = 'match'; render(); },
    rules: () => { S.rules = true; S.menu = false; if (S.screen === 'game') renderGame(); else render(); },
    closerules: () => { S.rules = false; if (S.screen === 'game') renderGame(); else render(); },
    resume: () => {
      const st = store.get('mercy-local'); if (!st) return;
      const lastLogN = (st.log[st.log.length - 1] || {}).n || 0, back = Object.assign(freshGame(), { lastLogN, fxLogN: lastLogN, fxPlayN: st.lastPlay ? st.lastPlay.n : 0 });
      if (st.mode === 'bots') { const me = st.human || 'U'; Object.assign(S, back, { mode: 'bots', st, me, v: E.view(st, me), screen: 'game', botIntKey: null }); render(); rankWatch(S.v); botKick(); return; }
      Object.assign(S, back, { mode: 'local', st, v: st, unlocked: null, screen: 'game' }); render();
    },
    addplayer: () => { const ps = S.setup.players; if (ps.length >= 10) return; const used = new Set(ps.map(p => p.piece)); ps.push({ id: 'L' + Date.now().toString(36) + ps.length, name: '', piece: E.PIECES.find(x => !used.has(x)) }); render(); },
    rmplayer: b => { S.setup.players.splice(+b.dataset.i, 1); render(); },
    pickpiece: b => { S.pickFor = +b.dataset.i; render(); },
    pickmine: () => { readOnline(); S.pickFor = 'me'; render(); },
    closepop: () => { S.pickFor = null; render(); },
    setpiece: b => {
      const pc = b.dataset.p;
      if (S.pickFor === 'me') { if (S.screen === 'lobby') { S.pickFor = null; act({ t: 'piece', piece: pc }); render(); return; } S.myPiece = pc; savePrefs(); }
      else S.setup.players[S.pickFor].piece = pc;
      S.pickFor = null; render();
    },
    startlocal: () => {
      const ps = S.setup.players, st = E.newGame('local', seed());
      ps.forEach((p, i) => E.addPlayer(st, { id: p.id, name: p.name.trim() || 'Player ' + (i + 1), piece: p.piece }));
      const r = E.apply(st, st.players[0].id, { t: 'start' }); if (!r.ok) return toast(r.error);
      Object.assign(S, freshGame(), { mode: 'local', st, v: st, unlocked: null, screen: 'game' }); store.set('mercy-local', st); render();
    },
    create: () => createRoom(),
    join: () => joinRoom(),
    copycode: () => copy(S.code, 'Code copied: ' + S.code),
    copylink: () => copy(location.href.split('#')[0] + '#join-' + S.code, 'Invite link copied'),
    hoststart: () => act({ t: 'start' }),
    leave: () => { if (S.screen === 'lobby') return goHome(); S.menu = true; S.confirmLeave = true; renderGame(); },
    leavego: () => goHome(),
    menu: () => { S.menu = true; S.confirmLeave = false; renderGame(); },
    closeov: () => { S.menu = false; S.confirmLeave = false; S.intPick = false; renderGame(); },
    card: b => { const c = b.dataset.c; S.sel = S.sel === c ? null : c; S.tgt = null; Snd.play('select'); drawHand(S.v); },
    tgt: b => { S.tgt = b.dataset.id; Snd.play('select'); drawHand(S.v); },
    unsel: () => { S.sel = null; S.tgt = null; drawHand(S.v); },
    play: () => {
      if (!S.sel) return;
      const b = document.querySelector('.card.sel'); // the card flies from your hand
      S.flyFrom = b ? { c: S.sel, r: b.getBoundingClientRect(), at: Date.now() } : null;
      act({ t: 'play', card: S.sel, target: S.tgt || undefined });
    },
    skip: () => act({ t: 'skip' }),
    interrupt: () => act({ t: 'interrupt' }),
    playfor: () => act({ t: 'auto' }),
    unlock: b => { S.unlocked = b.dataset.id; S.sel = null; renderGame(); },
    intpick: () => { S.intPick = true; S.unlocked = null; renderGame(); },
    intwho: b => { S.intWho = b.dataset.id; S.intPick = false; S.unlocked = null; renderGame(); },
    intgo: () => { const who = S.intWho; S.intWho = null; if (!act({ t: 'interrupt' }, who)) renderGame(); },
    intcancel: () => { S.intWho = null; S.unlocked = null; renderGame(); },
    vote: b => act(S.mode === 'local' ? { t: 'side', side: b.dataset.s } : { t: 'vote', side: b.dataset.s }),
    forcevotes: () => act({ t: 'forceVotes' }),
    rps: b => act({ t: 'rps', shape: b.dataset.s }),
    rpsauto: () => act({ t: 'rpsAuto' }),
    rpssel: b => {
      const r = S.v.rps, need = r.ctx === 'leftover' ? r.cards.length : 1, id = b.dataset.id, i = S.rpsSel.indexOf(id);
      if (i >= 0) S.rpsSel.splice(i, 1); else { if (need === 1) S.rpsSel = []; if (S.rpsSel.length < need) S.rpsSel.push(id); }
      drawOverlay(S.v);
    },
    rpsdone: () => act({ t: 'rpsWin', ids: S.rpsSel.slice() }),
    again: () => { S.lastLogN = 0; act({ t: 'start' }); }
  };
  function copy(text, ok) {
    try { navigator.clipboard.writeText(text).then(() => toast(ok), () => toast('Your code: ' + text, 6000)); } catch (e) { toast('Your code: ' + text, 6000); }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const f = H[b.dataset.a]; if (f) { e.preventDefault(); if (b.classList.contains('btn') && b.dataset.a !== 'play') Snd.play('tap'); f(b); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'ac-hide' && S.acct) { // show me on the leaderboard, or not
      S.acct.mercy.hide = !e.target.checked; acctSave(); S.lb = null;
      toast(e.target.checked ? "You're on the leaderboard." : "You're hidden from the leaderboard.", 2500);
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('.inp[data-i]')) S.setup.players[+t.dataset.i].name = t.value;
    if (t.id === 'on-code') { const p = t.selectionStart; t.value = t.value.toUpperCase().replace(/[^A-Z]/g, ''); try { t.setSelectionRange(p, p); } catch (x) { } }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (S.avOpen) H.avclose(); else if (S.pickFor != null) H.closepop(); else if (S.rules) H.closerules(); else if (S.menu || S.intPick) H.closeov(); }
    if (e.key === 'Enter' && e.target.id === 'on-code') joinRoom();
    if (e.key === 'Enter' && e.target.id === 'on-name' && S.screen === 'match') findMatch();
    if (e.key === 'Enter' && S.screen === 'account' && /^ac-/.test(e.target.id)) { const b = document.querySelector('main .btn.red.wide'); if (b) b.click(); }
  });
  window.addEventListener('beforeunload', () => { if (S.mode === 'client' && S.net) try { S.net.send({ k: 'bye' }); } catch (e) { } });
  function readAcct() {
    const g = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
    const f = { name: g('ac-name').slice(0, 16), email: g('ac-email'), pass: (document.getElementById('ac-pass') || {}).value || '' };
    if (f.email) S.acctEmail = f.email;
    if (f.name) S.acctName = f.name; // keep what was typed if the form is shown again
    return f;
  }
  async function acctDo(fn) { // read the form first, then show "One moment…" while it works
    if (S.acctBusy) return;
    const f = readAcct();
    S.acctBusy = true; S.acctMsg = 'One moment…'; render();
    try { await fn(f); if (S.acctMsg === 'One moment…') S.acctMsg = ''; } catch (e) { S.acctMsg = e.message || String(e); }
    S.acctBusy = false; render();
  }
  function signedIn(msg) {
    S.acct = acctFrom(Acct.user());
    if (S.acct) { S.myName = S.acct.name; savePrefs(); adoptAv(); } // signed in: play under your account's name and picture
    S.screen = 'home'; S.acctMsg = ''; S.lb = null; toast(msg, 4000);
  }
  async function acctStart() { // on opening the game: finish any email or Google link, then load who is signed in
    S.acctOK = !!(await Acct.available());
    const r = await Acct.fromLink();
    const u = Acct.user() || await Acct.load();
    S.acct = acctFrom(u);
    if (S.acct) { S.myName = S.acct.name; adoptAv(); }
    if (r && r.error) toast(r.error, 6000);
    else if (r && r.done === 'confirmed') toast('Your account is ready. Welcome!', 4500);
    else if (r && r.done === 'google') toast('Signed in.', 3500);
    else if (r && r.done === 'recovery') { S.screen = 'account'; S.acctView = 'newpass'; }
    if (S.screen === 'home' || S.screen === 'account' || S.screen === 'bots' || S.screen === 'match' || S.screen === 'online' || S.screen === 'leaders') render();
  }
  // Show off an animation without playing a game: add ?fx=levelup, ?fx=leveldown, ?fx=mercy, ?fx=nomercy or ?fx=coins to the address.
  function demo(which) {
    Snd.unlock && Snd.unlock();
    if (which === 'levelup') return showLevelFx({ before: 1188, after: 1204 });
    if (which === 'leveldown') return showLevelFx({ before: 1203, after: 1189 });
    if (which === 'mercy' || which === 'nomercy') return sideFlash(which);
    if (which === 'coins' && FX) { Snd.play('win'); FX.coinsTo({ left: innerWidth / 2 - 20, top: innerHeight / 2 - 20, width: 40, height: 40 }, COIN_IMGS(), 26); }
  }
  window.MercyApp = { S, H, act, demo, showLevelFx }; // handy for testing
  render();
  acctStart();
  if (Q.get('fx')) setTimeout(() => demo(Q.get('fx')), 800);
})();
