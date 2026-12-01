/* MERCY rules engine. Pure game state + actions; used by the host device (or the one device in pass-and-play). */
(function (root) {
  'use strict';
  const SIDE_NAME = { mercy: 'Mercy', nomercy: 'No Mercy' };
  const OTHER = { mercy: 'nomercy', nomercy: 'mercy' };
  // Space types for spaces 1..40, read from the printed boards.
  const BOARD = {
    mercy: [null, 'start', 'blue', 'safe', 'prison', 'red', 'safe', 'blue', 'prison', 'safe', 'blue',
      'red', 'safe', 'prison', 'blue', 'safe', 'black', 'red', 'safe', 'blue', 'prison',
      'safe', 'blue', 'red', 'safe', 'prison', 'blue', 'safe', 'red', 'blue', 'prison',
      'safe', 'blue', 'black', 'safe', 'safe', 'prison', 'blue', 'safe', 'safe', 'safe'],
    nomercy: [null, 'start', 'red', 'prison', 'black', 'safe', 'red', 'blue', 'prison', 'black', 'red',
      'safe', 'prison', 'red', 'black', 'blue', 'prison', 'red', 'safe', 'black', 'prison',
      'red', 'blue', 'safe', 'black', 'prison', 'red', 'black', 'safe', 'prison', 'red',
      'blue', 'black', 'prison', 'red', 'safe', 'safe', 'safe', 'red', 'blue', 'safe']
  };
  const SPACE_NAME = { start: 'START', safe: 'Safe', prison: 'Prison', blue: 'Blue Portal', red: 'Red Portal', black: 'Black Portal' };
  const COUNTS = {
    mercy: { n1: 5, n2: 5, n3: 5, n4: 5, n5: 5, n6: 5, swap: 4, revive: 4, escape: 4, interrupt: 2, setback: 2, no_mercy: 2, flip: 2 },
    nomercy: { n1: 4, n2: 4, n3: 3, n4: 3, n5: 3, n6: 3, swap: 1, revive: 1, escape: 1, interrupt: 8, setback: 8, no_mercy: 9, flip: 2 }
  };
  const KIND = {
    swap: { name: 'Swap', text: 'Switch positions with another player.', target: true },
    escape: { name: 'Escape', text: 'Leave Prison immediately on your turn.' },
    revive: { name: 'Revive', text: 'Cancel a previous negative effect when you choose to use it on your turn.' },
    no_mercy: { name: 'No Mercy', text: 'Choose another player and send them directly to Prison.', target: true },
    setback: { name: 'Setback', text: 'Choose another player and move them backward 5 spaces.', target: true },
    interrupt: { name: 'Interrupt', text: "Interrupt another player's turn and take your turn immediately." },
    flip: { name: 'Flip', text: 'Flip the board over to the other side.' }
  };
  for (let n = 1; n <= 6; n++) KIND['n' + n] = { name: String(n), text: 'Move forward ' + n + (n === 1 ? ' space.' : ' spaces.'), num: n };
  const CARD = {};
  for (const side of ['mercy', 'nomercy']) {
    let i = 0;
    for (const kind in COUNTS[side]) for (let k = 0; k < COUNTS[side][kind]; k++) CARD[(side === 'mercy' ? 'm' : 'n') + (i++)] = { side, kind };
  }
  const PIECES = ['diamond', 'crown', 'trophy', 'goldbar', 'money', 'car', 'mansion', 'chest', 'key', 'jet'];
  const PIECE_NAME = { diamond: 'Diamond', crown: 'Crown', trophy: 'Trophy', goldbar: 'Gold bar', money: 'Stack of money', car: 'Sports car', mansion: 'Mansion', chest: 'Treasure chest', key: 'Key', jet: 'Private jet' };
  const LAPS_TO_WIN = 3, PRISON_TURNS = 5, SETBACK = 5, MAXP = 10;
  const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

  // ---------- helpers
  function rnd(st) { let t = (st.rng = (st.rng + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(st, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(st) * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  const prog = p => p.laps * 40 + (p.pos - 1);
  function setProg(p, P) { p.laps = Math.floor(P / 40); p.pos = (P % 40) + 1; }
  const idx = (st, id) => st.players.findIndex(p => p.id === id);
  const byId = (st, id) => st.players.find(p => p.id === id);
  // ev: extra details for the animations, e.g. a move: { p: who, a: from space, b: landed on, c: ended on, m: cards number }
  function log(st, txt, kind, ev) { const l = { n: ++st.logN, t: txt, k: kind || '' }; if (ev) l.e = ev; st.log.push(l); if (st.log.length > 80) st.log.shift(); }
  const nm = p => p.name;
  const spaceOf = (st, pos) => BOARD[st.side][pos];
  const cardName = id => KIND[CARD[id].kind].name;
  function deckFor(side) { return Object.keys(CARD).filter(id => CARD[id].side === side); }
  function setNeg(st, p, lost, prison, what) { if (lost > 0 || prison) p.neg = { at: st.clock, lost: lost, prison: !!prison, what: what }; }

  function newGame(mode, seed) {
    return {
      v: 1, mode: mode || 'local', phase: 'lobby', rng: (seed >>> 0) || 1, clock: 0, logN: 0,
      players: [], side: null, played: [], turn: 0, actor: null, interruptOf: null,
      rps: null, rpsLast: null, cont: null, log: [], winner: null, turnCount: 0,
      lastPlay: null, playN: 0, again: null // the last card played (for the animation), who wants a rematch
    };
  }
  function addPlayer(st, o) {
    if (st.phase !== 'lobby') return err('The game has already started.');
    if (st.players.length >= MAXP) return err('A game has at most ' + MAXP + ' players.');
    if (byId(st, o.id)) return err('Already in the game.');
    let piece = o.piece;
    if (!piece || st.players.some(p => p.piece === piece)) piece = PIECES.find(x => !st.players.some(p => p.piece === x));
    st.players.push({ id: o.id, name: (String(o.name || '').trim().slice(0, 16)) || ('Player ' + (st.players.length + 1)), piece, pos: 1, laps: 0, prison: 0, hand: [], neg: null, vote: null, ts: 0 });
    return ok();
  }
  function removePlayer(st, id) {
    if (st.phase !== 'lobby') return err('Players can only leave before the game starts.');
    const i = idx(st, id); if (i < 0) return err('Not in the game.');
    st.players.splice(i, 1); return ok();
  }
  const ok = () => ({ ok: true });
  const err = m => ({ ok: false, error: m });

  // ---------- flow
  function startGame(st) {
    const n = st.players.length;
    if (n < 2) return err('You need at least 2 players.');
    if (new Set(st.players.map(p => p.piece)).size !== n) return err('Every player needs a different piece.');
    for (const p of st.players) Object.assign(p, { pos: 1, laps: 0, prison: 0, hand: [], neg: null, vote: null });
    st.phase = 'vote'; st.side = null; st.played = []; st.winner = null; st.rps = null; st.rpsLast = null; st.cont = null; st.actor = null; st.interruptOf = null; st.turnCount = 0;
    st.again = null; st.lastPlay = null;
    log(st, 'New game with ' + n + ' players. Everyone starts on START.');
    return ok();
  }
  function setSide(st, side) {
    st.side = side;
    log(st, 'The ' + SIDE_NAME[side] + ' side faces up. Everyone plays with the Show ' + SIDE_NAME[side] + ' deck.', side, { side });
    st.cont = { k: 'first' };
    deal(st, shuffle(st, deckFor(side)));
  }
  function deal(st, cards) {
    const n = st.players.length, each = Math.floor(cards.length / n);
    for (let r = 0; r < each; r++) for (const p of st.players) p.hand.push(cards.pop());
    log(st, 'Cards dealt: ' + each + ' each' + (cards.length ? ', ' + cards.length + ' left over.' : '.'), '', { deal: each });
    if (cards.length) startRps(st, 'leftover', st.players.map(p => p.id), cards);
    else resume(st);
  }
  function resume(st) {
    const c = st.cont; st.cont = null;
    if (!c) return;
    if (c.k === 'first') startRps(st, 'first', st.players.map(p => p.id));
    else if (c.k === 'begin') beginTurn(st, c.resumed);
    else if (c.k === 'finish') finishAction(st, c.a);
  }
  function startRps(st, ctx, parts, cards) {
    st.phase = 'rps';
    st.rps = { ctx, parts: parts.slice(), picks: {}, round: 1, cards: cards || null };
  }
  function rpsWinners(st, winners) { // ctx-specific handling after a decisive round
    const r = st.rps;
    if (r.ctx === 'leftover') {
      if (winners.length <= r.cards.length) {
        for (const id of winners) byId(st, id).hand.push(r.cards.pop());
        log(st, winners.map(id => nm(byId(st, id))).join(', ') + (winners.length > 1 ? ' each get' : ' gets') + ' a left-over card.');
        r.parts = r.parts.filter(id => winners.indexOf(id) < 0);
        if (!r.cards.length) { st.rps = null; resume(st); return; }
      } else r.parts = winners.slice();
      r.picks = {}; r.round++;
      return;
    }
    if (winners.length > 1) { r.parts = winners.slice(); r.picks = {}; r.round++; return; }
    const w = byId(st, winners[0]); st.rps = null;
    if (r.ctx === 'vote') { log(st, nm(w) + ' wins rock paper scissors, so their vote decides.'); setSide(st, w.vote); }
    else { st.turn = idx(st, w.id); log(st, nm(w) + ' goes first. Turns go to the left.'); beginTurn(st); }
  }
  function rpsRound(st) {
    const r = st.rps, shapes = new Set(r.parts.map(id => r.picks[id]));
    if (shapes.size !== 2) { st.rpsLast = { ctx: r.ctx, round: r.round, picks: Object.assign({}, r.picks), winners: [] }; r.picks = {}; r.round++; return; }
    const [a, b] = [...shapes], win = BEATS[a] === b ? a : b;
    const winners = r.parts.filter(id => r.picks[id] === win);
    st.rpsLast = { ctx: r.ctx, round: r.round, picks: Object.assign({}, r.picks), winners: winners.slice() };
    rpsWinners(st, winners);
  }
  function tally(st) {
    const m = st.players.filter(p => p.vote === 'mercy').length, nmc = st.players.filter(p => p.vote === 'nomercy').length;
    log(st, 'Vote: ' + m + ' for Mercy, ' + nmc + ' for No Mercy.');
    if (m === nmc) { log(st, "It's a tie: rock paper scissors decides."); startRps(st, 'vote', st.players.filter(p => p.vote).map(p => p.id)); }
    else setSide(st, m > nmc ? 'mercy' : 'nomercy');
  }
  function canFree(p) { return p.hand.some(c => CARD[c].kind === 'escape') || (p.neg && p.neg.prison && p.hand.some(c => CARD[c].kind === 'revive')); }
  function beginTurn(st, resumed) {
    for (let guard = 0; guard < 400; guard++) {
      if (st.phase === 'over') return;
      const p = st.players[st.turn];
      if (!resumed) p.ts = st.clock + 0.5;
      resumed = false;
      st.phase = 'turn'; st.actor = null; st.interruptOf = null;
      if (p.prison > 0) {
        if (canFree(p)) return;
        p.prison--; st.turnCount++;
        log(st, nm(p) + ' is in Prison and misses a turn' + (p.prison ? ' (' + p.prison + ' more).' : '. That was the last one.'), 'prison');
        endFor(st, p); st.turn = (st.turn + 1) % st.players.length; continue;
      }
      if (!p.hand.length) {
        if (!st.played.length) { log(st, nm(p) + ' has no cards and there are none to deal, so the turn passes.'); endFor(st, p); st.turn = (st.turn + 1) % st.players.length; continue; }
        log(st, nm(p) + ' is out of cards: the played cards are shuffled and dealt out again to everyone.');
        st.cont = { k: 'begin' };
        deal(st, shuffle(st, st.played.splice(0)));
        return;
      }
      return;
    }
  }
  function endFor(st, p) { if (p.neg && p.neg.at < p.ts) p.neg = null; }
  function finishAction(st, a) {
    if (st.phase === 'over') return;
    endFor(st, st.players[a]); st.turnCount++;
    if (st.actor !== null) { st.actor = null; st.interruptOf = null; beginTurn(st, true); }
    else { st.turn = (st.turn + 1) % st.players.length; beginTurn(st); }
  }
  const actingIndex = st => (st.actor !== null ? st.actor : st.turn);

  // ---------- card effects
  function moveForward(st, p, n) {
    const before = prog(p), lapsBefore = p.laps, from = p.pos;
    setProg(p, before + n);
    const ev = { p: p.id, a: from, b: p.pos, c: p.pos, m: n }; // for the animation: from, landed on, ended on
    let msg = nm(p) + ' plays ' + n + ' and moves to space ' + p.pos;
    if (p.laps > lapsBefore) {
      if (p.laps >= LAPS_TO_WIN) { log(st, msg + ', going past space 40 for the 3rd time!', 'win', ev); st.winner = p.id; st.phase = 'over'; log(st, nm(p) + ' WINS!', 'win', { win: p.id }); return; }
      msg += ' (past space 40: lap ' + p.laps + ' of 3 done)';
      ev.lap = p.laps;
    }
    const type = spaceOf(st, p.pos), B = BOARD[st.side];
    if (type === 'prison') { p.prison = PRISON_TURNS; setNeg(st, p, 0, true, 'Prison'); log(st, msg + ': Prison! Misses the next ' + PRISON_TURNS + ' turns.', 'prison', ev); return; }
    if (type === 'blue') {
      let to = 0; for (let k = p.pos + 1; k <= 40; k++) if (B[k] === 'blue') { to = k; break; }
      if (to) { ev.c = to; log(st, msg + ': Blue Portal! Teleports forward to space ' + to + '.', 'blue', ev); p.pos = to; }
      else log(st, msg + ': the last Blue Portal, so nothing happens.', 'blue', Object.assign(ev, { dud: 1 }));
      return;
    }
    if (type === 'red') {
      let to = 0; for (let k = p.pos - 1; k >= 1; k--) if (B[k] === 'red') { to = k; break; }
      if (to) { const P0 = prog(p); p.pos = to; ev.c = to; setNeg(st, p, P0 - prog(p), false, 'Red Portal'); log(st, msg + ': Red Portal! Back to space ' + to + '.', 'red', ev); }
      else log(st, msg + ': the first Red Portal, so nothing happens.', 'red', Object.assign(ev, { dud: 1 }));
      return;
    }
    if (type === 'black') { const P0 = prog(p); p.pos = 1; ev.c = 1; setNeg(st, p, P0 - prog(p), false, 'Black Portal'); log(st, msg + ': Black Portal! Back to START.', 'black', ev); return; }
    log(st, msg + ' (' + SPACE_NAME[type] + ').', '', ev);
  }
  function doCard(st, a, card, target) {
    const p = st.players[a], kind = CARD[card].kind, K = KIND[kind];
    const t = target ? byId(st, target) : null;
    if (K.num) return moveForward(st, p, K.num);
    switch (kind) {
      case 'swap': {
        const Pp = prog(p), Pt = prog(t), x = p.pos; p.pos = t.pos; t.pos = x;
        if (prog(t) < Pt) setNeg(st, t, Pt - prog(t), false, 'Swap');
        if (prog(p) < Pp) setNeg(st, p, Pp - prog(p), false, 'Swap');
        log(st, nm(p) + ' plays Swap with ' + nm(t) + ': ' + nm(p) + ' is now on space ' + p.pos + ', ' + nm(t) + ' on space ' + t.pos + '.', 'swap', { p: p.id, t: t.id });
        return;
      }
      case 'escape':
        if (p.prison > 0) { p.prison = 0; if (p.neg && p.neg.prison) p.neg = null; log(st, nm(p) + ' plays Escape and leaves Prison!', 'escape', { p: p.id }); }
        else log(st, nm(p) + ' plays Escape (not in Prison, so no effect).');
        return;
      case 'revive':
        if (p.neg) {
          const g = p.neg; let msg = nm(p) + ' plays Revive and cancels the ' + g.what;
          if (g.lost > 0) { setProg(p, Math.min(prog(p) + g.lost, p.laps * 40 + 39)); msg += ': back to space ' + p.pos; }
          if (g.prison && p.prison) { p.prison = 0; msg += (g.lost > 0 ? ' and' : ':') + ' out of Prison'; }
          p.neg = null; log(st, msg + '.', 'revive', { p: p.id });
        } else log(st, nm(p) + ' plays Revive (nothing to cancel, so no effect).');
        return;
      case 'no_mercy': {
        const pr = []; for (let k = 1; k <= 40; k++) if (spaceOf(st, k) === 'prison') pr.push(k);
        const behind = pr.filter(k => k < t.pos), dest = behind.length ? behind[behind.length - 1] : pr[0];
        const P0 = prog(t); t.pos = dest; t.prison = PRISON_TURNS;
        setNeg(st, t, Math.max(0, P0 - prog(t)), true, 'No Mercy');
        log(st, nm(p) + ' plays No Mercy on ' + nm(t) + ': ' + nm(t) + ' goes to Prison on space ' + dest + ' and misses ' + PRISON_TURNS + ' turns.', 'nomercy', { p: t.id, by: p.id, card: 'no_mercy' });
        return;
      }
      case 'setback': {
        const P0 = prog(t), P1 = Math.max(t.laps * 40, P0 - SETBACK); setProg(t, P1);
        setNeg(st, t, P0 - P1, false, 'Setback');
        log(st, nm(p) + ' plays Setback on ' + nm(t) + ': ' + nm(t) + ' goes back ' + (P0 - P1) + (P0 - P1 === 1 ? ' space' : ' spaces') + ' to space ' + t.pos + (P0 - P1 < SETBACK ? ' (nobody goes back past START)' : '') + '.', 'setback', { p: t.id, by: p.id });
        return;
      }
      case 'interrupt':
        log(st, nm(p) + ' plays Interrupt on their own turn (no effect).');
        return;
      case 'flip': {
        const to = OTHER[st.side];
        for (const q of st.players) q.hand = [];
        st.played = [];
        log(st, nm(p) + ' plays Flip! The board flips to the ' + SIDE_NAME[to] + ' side. Everyone keeps their space and laps, hands back their cards, and the Show ' + SIDE_NAME[to] + ' deck is dealt.', 'flip', { side: to, by: p.id });
        st.side = to;
        st.cont = { k: 'finish', a: a };
        deal(st, shuffle(st, deckFor(to)));
        return 'deferred';
      }
    }
  }

  // ---------- what a player may do (used by the UI and to validate)
  function canInterrupt(st, id) {
    if (st.phase !== 'turn' || st.actor !== null) return false;
    const i = idx(st, id); if (i < 0 || i === st.turn) return false;
    const p = st.players[i];
    return p.prison === 0 && p.hand.length >= 2 && p.hand.some(c => CARD[c].kind === 'interrupt');
  }
  function options(st, id) {
    const o = { act: false, cards: {}, skip: false, interrupt: canInterrupt(st, id), vote: false, rps: false };
    if (st.phase === 'vote') o.vote = !!byId(st, id) && !byId(st, id).vote;
    if (st.phase === 'rps' && st.rps) o.rps = st.rps.parts.indexOf(id) >= 0 && !st.rps.picks[id];
    if (st.phase !== 'turn') return o;
    const a = actingIndex(st), p = st.players[a];
    if (!p || p.id !== id) return o;
    o.act = true;
    for (const c of p.hand) {
      const k = CARD[c].kind;
      if (p.prison > 0) {
        if (k === 'escape') o.cards[c] = { target: false, note: 'Leave Prison now' };
        else if (k === 'revive' && p.neg && p.neg.prison) o.cards[c] = { target: false, note: 'Cancel the ' + p.neg.what + ' and leave Prison' };
      } else {
        let note = '';
        if (k === 'escape') note = 'No effect (not in Prison)';
        else if (k === 'revive') note = p.neg ? 'Cancel the ' + p.neg.what : 'No effect (nothing to cancel)';
        else if (k === 'interrupt') note = 'No effect on your own turn';
        o.cards[c] = { target: !!KIND[k].target, note: note };
      }
    }
    o.skip = p.prison > 0;
    return o;
  }

  // ---------- apply an action from a player (the only way state changes after setup)
  function apply(st, id, a) {
    if (!a || typeof a.t !== 'string') return err('Bad action.');
    const p = byId(st, id);
    switch (a.t) {
      case 'start':
        if (st.phase !== 'lobby' && st.phase !== 'over') return err('Already started.');
        if (st.phase === 'over') st.phase = 'lobby';
        return startGame(st);
      case 'piece': {
        if (st.phase !== 'lobby' || !p) return err('Pieces are picked before the game starts.');
        if (PIECES.indexOf(a.piece) < 0) return err('Unknown piece.');
        if (st.players.some(q => q.piece === a.piece && q !== p)) return err('Someone already has that piece.');
        p.piece = a.piece; return ok();
      }
      case 'vote':
        if (st.phase !== 'vote' || !p) return err('Not voting now.');
        if (!OTHER[a.side]) return err('Bad side.');
        if (p.vote) return err('You already voted.');
        st.clock++; p.vote = a.side;
        if (st.players.every(q => q.vote)) tally(st);
        return ok();
      case 'forceVotes': // host: count the votes that are in (players who left the room)
        if (st.phase !== 'vote') return err('Not voting now.');
        if (!st.players.some(q => q.vote)) return err('Nobody has voted yet.');
        st.clock++; tally(st); return ok();
      case 'side': // pass-and-play: the table voted out loud
        if (st.phase !== 'vote') return err('Not voting now.');
        if (!OTHER[a.side]) return err('Bad side.');
        st.clock++; setSide(st, a.side); return ok();
      case 'rps': {
        const r = st.rps;
        if (st.phase !== 'rps' || !r || !p) return err('No rock paper scissors now.');
        if (r.parts.indexOf(id) < 0) return err('You are not in this round.');
        if (!BEATS[a.shape]) return err('Pick rock, paper or scissors.');
        if (r.picks[id]) return err('You already picked.');
        st.clock++; r.picks[id] = a.shape;
        if (r.parts.every(q => r.picks[q])) rpsRound(st);
        return ok();
      }
      case 'rpsAuto': { // host: pick at random for anyone who hasn't (left the room)
        const r = st.rps; if (st.phase !== 'rps' || !r) return err('No rock paper scissors now.');
        const S = ['rock', 'paper', 'scissors'];
        for (const q of r.parts) if (!r.picks[q]) r.picks[q] = S[Math.floor(rnd(st) * 3)];
        st.clock++; rpsRound(st); return ok();
      }
      case 'rpsWin': { // pass-and-play: rock paper scissors played for real, tap the winner(s)
        const r = st.rps; if (st.phase !== 'rps' || !r) return err('No rock paper scissors now.');
        const ids = Array.isArray(a.ids) ? [...new Set(a.ids)] : [];
        const need = r.ctx === 'leftover' ? r.cards.length : 1;
        if (ids.length !== need || ids.some(x => r.parts.indexOf(x) < 0)) return err(need === 1 ? 'Pick the winner.' : 'Pick ' + need + ' winners.');
        st.clock++; st.rpsLast = { ctx: r.ctx, round: r.round, picks: {}, winners: ids.slice() };
        rpsWinners(st, ids); return ok();
      }
      case 'interrupt': {
        if (!canInterrupt(st, id)) return err("You can't Interrupt right now.");
        const c = p.hand.find(x => CARD[x].kind === 'interrupt');
        st.clock++;
        p.hand.splice(p.hand.indexOf(c), 1); st.played.push(c);
        st.lastPlay = { n: (st.playN = (st.playN || 0) + 1), p: id, c };
        st.interruptOf = st.turn; st.actor = idx(st, id); p.ts = st.clock + 0.5;
        log(st, nm(p) + ' plays Interrupt and cuts in on ' + nm(st.players[st.turn]) + "'s turn!", 'interrupt', { p: id });
        return ok();
      }
      case 'skip': {
        if (st.phase !== 'turn') return err('Not your turn.');
        const ai = actingIndex(st), q = st.players[ai];
        if (q.id !== id) return err('Not your turn.');
        if (!(q.prison > 0)) return err('Only a player in Prison can skip a turn.');
        st.clock++; q.prison--;
        log(st, nm(q) + ' stays in Prison and misses a turn' + (q.prison ? ' (' + q.prison + ' more).' : '. That was the last one.'), 'prison');
        finishAction(st, ai); return ok();
      }
      case 'play': {
        if (st.phase !== 'turn') return err('Not your turn.');
        const ai = actingIndex(st), q = st.players[ai];
        if (q.id !== id) return err('Not your turn.');
        const o = options(st, id), c = a.card;
        if (!o.cards[c]) return err(q.prison > 0 ? 'In Prison you can only play Escape or a Revive that cancels it.' : 'You do not have that card.');
        if (o.cards[c].target) {
          const t = byId(st, a.target);
          if (!t || t.id === id) return err('Choose another player.');
        }
        st.clock++;
        q.hand.splice(q.hand.indexOf(c), 1); st.played.push(c);
        st.lastPlay = { n: (st.playN = (st.playN || 0) + 1), p: id, c, t: o.cards[c].target ? a.target : undefined };
        const r = doCard(st, ai, c, o.cards[c].target ? a.target : null);
        if (st.phase === 'over') return ok();
        if (r !== 'deferred') finishAction(st, ai);
        return ok();
      }
      case 'lobby': // after a game: everyone goes back to the room, so the host can change robots and start again
        if (st.phase !== 'over') return err('The game is still going.');
        st.phase = 'lobby'; st.rps = null; st.actor = null; st.interruptOf = null; st.again = null;
        return ok();
      case 'again': // after a game: "I want a rematch". When everyone has said yes, the host starts a new game in the same room.
        if (st.phase !== 'over' || !p) return err('You can ask for a rematch when a game ends.');
        st.again = st.again || {}; st.again[id] = 1;
        return ok();
      case 'auto': { // host plays for someone who left: a random legal move
        const r = autoAction(st);
        if (!r) return err('Nothing to do.');
        return apply(st, r.id, r.a);
      }
    }
    return err('Unknown action.');
  }
  function autoAction(st) { // a random legal action for whoever the game is waiting on (bots, people who left)
    if (st.phase === 'vote') { const p = st.players.find(q => !q.vote); return p ? { id: p.id, a: { t: 'vote', side: rnd(st) < 0.5 ? 'mercy' : 'nomercy' } } : null; }
    if (st.phase === 'rps') { const r = st.rps, q = r.parts.find(x => !r.picks[x]); return q ? { id: q, a: { t: 'rps', shape: ['rock', 'paper', 'scissors'][Math.floor(rnd(st) * 3)] } } : null; }
    if (st.phase !== 'turn') return null;
    const p = st.players[actingIndex(st)], o = options(st, p.id), cs = Object.keys(o.cards);
    if (p.prison > 0 && (!cs.length || rnd(st) < 0.3)) return { id: p.id, a: { t: 'skip' } };
    if (!cs.length) return null;
    const c = cs[Math.floor(rnd(st) * cs.length)], others = st.players.filter(q => q.id !== p.id);
    return { id: p.id, a: { t: 'play', card: c, target: o.cards[c].target ? others[Math.floor(rnd(st) * others.length)].id : undefined } };
  }
  function view(st, vid) { // what one player is allowed to see
    const s = JSON.parse(JSON.stringify(st));
    delete s.rng;
    for (const p of s.players) { p.cards = p.hand.length; if (p.id !== vid) p.hand = []; }
    if (s.rps) { const pk = {}; for (const k in s.rps.picks) pk[k] = k === vid ? s.rps.picks[k] : 'hidden'; s.rps.picks = pk; s.rps.left = s.rps.cards ? s.rps.cards.length : 0; s.rps.cards = null; }
    return s;
  }
  const api = { BOARD, SPACE_NAME, SIDE_NAME, CARD, KIND, COUNTS, PIECES, PIECE_NAME, LAPS_TO_WIN, PRISON_TURNS,
    newGame, addPlayer, removePlayer, apply, options, canInterrupt, view, autoAction, actingIndex, cardName, prog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MercyEngine = api;
})(this);
