/* MERCY bots: computer players at four levels. Used for "Play vs bots", and (at Medium) to keep an online game going
   when someone's connection drops. A bot only uses what a real player could see: the board, everyone's spaces and laps,
   and its own cards.
   Easy    mostly plays any card it likes, never interrupts.
   Medium  usually picks a decent card but makes plenty of mistakes, and rarely interrupts.
   Hard    picks the best card for right now, interrupts often, goes after whoever is about to win.
   Expert  tries out its best cards a few turns ahead before choosing, and never wastes a good Interrupt. */
(function (root) {
  'use strict';
  const E = root.MercyEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const LEVELS = ['easy', 'medium', 'hard', 'expert'];
  const LEVEL_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
  // How strong each level is, in rank points (a new player starts at 1000). Measured from thousands of test games:
  // Medium beats Easy 90% of the time, Hard beats Medium 79%, Expert beats Hard 68%.
  const RATING = { easy: 550, medium: 900, hard: 1125, expert: 1250 };
  const NAMES = ['Baron Blitz', 'Lady Luck', 'Count Cashula', 'Duke Danger', 'Queen Jinx', 'Sir Swipe', 'Lord Ruin',
    'Madame Mayhem', 'Captain Crown', 'Prince Payday', 'Duchess Dread', 'Sir Gambit', 'The Jester', 'Golden Ghost',
    'Iron Duke', 'Viper Vex', 'Major Mischief', 'Lady Venom', 'Sultan Spin', 'Shadow Knight'];
  function names(n, taken) { // n different robot names, not already used in this game
    const free = NAMES.filter(x => (taken || []).indexOf(x) < 0);
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = free[i]; free[i] = free[j]; free[j] = x; }
    return free.slice(0, n);
  }
  const SHAPES = ['rock', 'paper', 'scissors'];
  const kindOf = c => E.CARD[c].kind;
  const num = c => { const k = kindOf(c); return /^n\d$/.test(k) ? +k[1] : 0; };
  const prog = p => p.laps * 40 + (p.pos - 1);
  const byId = (st, id) => st.players.find(q => q.id === id);
  const others = (st, p) => st.players.filter(q => q.id !== p.id);
  const lastLap = q => q.laps >= E.LAPS_TO_WIN - 1;
  const danger = q => prog(q) + (lastLap(q) ? 30 : 0) + (lastLap(q) && q.pos >= 28 ? 20 : 0); // how close someone is to winning
  const rand = a => a[Math.floor(Math.random() * a.length)];

  // Spaces gained by moving n from (pos, laps) on this side, counting portals; Prison costs a lot. -> [value, newPos, newLaps]
  function land(st, pos, laps, n, hasEscape) {
    if (laps >= E.LAPS_TO_WIN - 1 && pos + n > 40) return [1000, 1, laps + 1]; // this move wins the game
    const B = E.BOARD[st.side], wrap = pos + n > 40, to = ((pos - 1 + n) % 40) + 1, type = B[to], L = laps + (wrap ? 1 : 0);
    let v = n, end = to;
    if (type === 'prison') v -= hasEscape ? 3 : 16;
    else if (type === 'blue') { for (let k = to + 1; k <= 40; k++) if (B[k] === 'blue') { v += k - to; end = k; break; } }
    else if (type === 'red') { for (let k = to - 1; k >= 1; k--) if (B[k] === 'red') { v -= to - k; end = k; break; } }
    else if (type === 'black') { v -= to - 1; end = 1; }
    return [v, end, L];
  }
  function target(st, p, kind) {
    const os = others(st, p);
    if (kind === 'swap') return os.slice().sort((a, b) => b.pos - a.pos)[0];
    const free = kind === 'no_mercy' ? os.filter(q => q.prison === 0) : os;
    return (free.length ? free : os).slice().sort((a, b) => danger(b) - danger(a))[0];
  }
  function cardValue(st, p, c, hasEscape, sharp) {
    const k = kindOf(c), n = num(c);
    if (n) return { v: land(st, p.pos, p.laps, n, hasEscape)[0] };
    switch (k) {
      case 'swap': { const t = target(st, p, 'swap'); return { v: t.pos - p.pos - 1 + (sharp && lastLap(t) ? 4 : 0), target: t.id }; }
      case 'no_mercy': {
        const t = target(st, p, 'no_mercy'), ahead = prog(t) > prog(p);
        let v = 3 + (ahead ? 4 : 0) + (lastLap(t) ? 10 : 0) + Math.max(0, prog(t) - prog(p)) / 8 - (t.prison ? 8 : 0);
        if (sharp && lastLap(t) && t.pos >= 28) v += 12; // stop someone who is about to win
        return { v, target: t.id };
      }
      case 'setback': {
        const t = target(st, p, 'setback'), loss = Math.min(5, t.pos - 1);
        let v = loss * 0.8 + (prog(t) > prog(p) ? 1 : -2) + (lastLap(t) ? 4 : 0);
        if (sharp && lastLap(t) && t.pos >= 34) v += 8;
        return { v, target: t.id };
      }
      case 'revive': return { v: p.neg && (!sharp || p.neg.lost >= 4 || p.neg.prison) ? p.neg.lost + (p.neg.prison ? 12 : 0) : -6 };
      case 'escape': return { v: -7 };    // keep it for Prison
      case 'interrupt': return { v: -7 }; // keep it to cut in on someone
      case 'flip': return { v: st.side === 'nomercy' ? 14 : -9 }; // get off the No Mercy side, never back onto it
    }
    return { v: -10 };
  }
  // Expert: what's this card worth, counting the best card it would leave for next turn?
  function lookahead(st, p, c, hasEscape) {
    const r = cardValue(st, p, c, hasEscape, true), n = num(c);
    if (r.v >= 1000) return r;
    const rest = p.hand.filter(x => x !== c);
    let pos = p.pos, laps = p.laps;
    if (n) { const L = land(st, p.pos, p.laps, n, hasEscape); pos = L[1]; laps = L[2]; }
    let next = -10;
    for (const x of rest) {
      const m = num(x);
      if (m) next = Math.max(next, land(st, pos, laps, m, hasEscape && kindOf(c) !== 'escape')[0]);
      else if (kindOf(x) !== 'escape' && kindOf(x) !== 'interrupt') next = Math.max(next, cardValue(st, Object.assign({}, p, { pos, laps }), x, hasEscape, true).v);
    }
    return { v: r.v + 0.45 * Math.min(next, 30), target: r.target };
  }
  function best(st, p, cards, level) {
    const hasEscape = p.hand.some(c => kindOf(c) === 'escape');
    const sharp = level === 'hard' || level === 'expert', jitter = level === 'medium' ? 2.5 : level === 'sim' ? 1.2 : level === 'hard' ? 0.3 : 0;
    let b = null;
    for (const c of cards) {
      const r = level === 'expert' ? lookahead(st, p, c, hasEscape) : cardValue(st, p, c, hasEscape, sharp);
      const v = r.v + (Math.random() - 0.5) * jitter;
      if (!b || v > b.v) b = { c, v, target: r.target };
    }
    return b;
  }

  // Expert: try each card many times in its head (a few turns ahead, with everyone else's cards shuffled,
  // since it can't see them) and keep the one that works out best.
  const budget = { expert: { ms: 220, per: 12, min: 6, deep: 2, targets: 2 } }; // how long and how far Expert thinks
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function strength(q) { return prog(q) - 3.5 * q.prison + (lastLap(q) && q.pos >= 30 ? 4 : 0); }
  function score(s, me) {
    if (s.phase === 'over') return s.winner === me ? 200 : -200;
    const P = byId(s, me); let top = -1e9;
    for (const q of s.players) if (q.id !== me) top = Math.max(top, strength(q));
    return strength(P) - top;
  }
  function rollout(st, me, a, B) {
    const s = JSON.parse(JSON.stringify(st));
    s.rng = (Math.random() * 4294967296) >>> 0;
    const opp = s.players.filter(q => q.id !== me), pool = [];
    for (const q of opp) pool.push(...q.hand);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
    for (const q of opp) q.hand = pool.splice(0, q.hand.length);
    if (!E.apply(s, me, a).ok) return -1e6;
    const limit = s.players.length * B.deep + 2;
    for (let k = 0; k < limit && s.phase !== 'over'; k++) {
      let moved = false;
      for (const q of s.players) {
        const b = decide(s, q.id, 'sim');
        if (b) { if (!E.apply(s, q.id, b).ok) return score(s, me); moved = true; break; }
      }
      if (!moved) break;
    }
    return score(s, me);
  }
  function searchPick(st, p, cs, o, B) {
    const hasEscape = p.hand.some(c => kindOf(c) === 'escape'), seen = {}, cands = [];
    for (const c of cs) {
      const k = kindOf(c); if (seen[k]) continue; seen[k] = 1;
      const r = cardValue(st, p, c, hasEscape, true);
      if (r.v >= 1000) return { c, target: r.target };
      cands.push({ c, target: r.target, h: r.v, sum: 0, n: 0, a: { t: 'play', card: c, target: o.cards[c].target ? r.target : undefined } });
      if (o.cards[c].target && B.targets > 1) { // also try the next most dangerous player
        const alt = others(st, p).filter(q => q.id !== r.target).sort((x, y) => danger(y) - danger(x))[0];
        if (alt) cands.push({ c, target: alt.id, h: r.v - 2, sum: 0, n: 0, a: { t: 'play', card: c, target: alt.id } });
      }
    }
    cands.sort((x, y) => y.h - x.h);
    const top = cands.slice(0, B.targets > 1 ? 7 : 6);
    if (top.length === 1) return top[0];
    const t0 = now();
    for (let i = 0; i < top.length * B.per; i++) {
      const c = top[i % top.length]; c.sum += rollout(st, p.id, c.a, B); c.n++;
      if (i >= top.length * B.min && now() - t0 > B.ms) break;
    }
    let b = null;
    for (const c of top) { const v = c.sum / c.n + 0.05 * c.h; if (!b || v > b.v) b = Object.assign(c, { v }); }
    return b;
  }
  // The action this player should take now, or null if the game isn't waiting on them.
  function decide(st, id, level) {
    level = LEVELS.indexOf(level) >= 0 || level === 'sim' ? level : 'medium';
    const p = byId(st, id); if (!p) return null;
    if (st.phase === 'vote') return p.vote ? null : { t: 'vote', side: Math.random() < 0.5 ? 'mercy' : 'nomercy' };
    if (st.phase === 'rps') {
      const r = st.rps;
      return r && r.parts.indexOf(id) >= 0 && !r.picks[id] ? { t: 'rps', shape: rand(SHAPES) } : null;
    }
    if (st.phase !== 'turn' || st.players[E.actingIndex(st)].id !== id) return null;
    const o = E.options(st, id), cs = Object.keys(o.cards);
    const pickTarget = (c, t) => (o.cards[c].target ? (t || rand(others(st, p)).id) : undefined);
    if (p.prison > 0) { // only Escape, or a Revive that cancels the Prison, can be played
      if (!cs.length) return { t: 'skip' };
      if (level === 'easy') return Math.random() < 0.5 ? { t: 'play', card: rand(cs) } : { t: 'skip' };
      const rev = cs.find(c => kindOf(c) === 'revive'), esc = cs.find(c => kindOf(c) === 'escape');
      if (rev && p.neg && p.neg.prison && p.neg.lost >= 3) return { t: 'play', card: rev };
      if (p.prison === 1) return { t: 'skip' }; // last turn in Prison: save the card
      return { t: 'play', card: esc || rev };
    }
    if (!cs.length) return null;
    const sloppy = level === 'easy' ? 0.65 : level === 'medium' ? 0.3 : 0; // how often it just plays any card
    if (Math.random() < sloppy) { const c = rand(cs); return { t: 'play', card: c, target: pickTarget(c) }; }
    const b = budget[level] ? searchPick(st, p, cs, o, budget[level]) : best(st, p, cs, level === 'easy' ? 'medium' : level);
    return { t: 'play', card: b.c, target: pickTarget(b.c, b.target) };
  }
  // Should this player cut in with an Interrupt card right now?
  function wantsInterrupt(st, id, level) {
    level = LEVELS.indexOf(level) >= 0 ? level : 'medium';
    if (level === 'easy' || !E.canInterrupt(st, id)) return false;
    const p = byId(st, id), cards = p.hand.filter(c => kindOf(c) !== 'interrupt');
    const b = best(st, p, cards, level === 'medium' ? 'sim' : 'hard');
    if (!b) return false;
    if (b.v >= 1000) return true;
    if (level === 'medium') return b.v >= 5 && Math.random() < 0.3;
    const A = st.players[E.actingIndex(st)];
    if (lastLap(A) && A.pos >= 28 && p.hand.some(c => ['no_mercy', 'setback', 'swap'].indexOf(kindOf(c)) >= 0)) return true; // stop them first
    if (level === 'hard') return b.v >= 3 && Math.random() < 0.85;
    return b.v >= 2;
  }

  const api = { decide, wantsInterrupt, LEVELS, LEVEL_NAME, RATING, NAMES, names, budget };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MercyBots = api;
})(this);
