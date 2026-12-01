/* MERCY rank: points that go up when you beat people and down when they beat you (like chess ratings).
   Everyone starts at 1000 points = Level 1. Every 50 points is one level. Your level can drop.
   After a game, everyone is put in order: the winner first, then by how far round the board they got.
   You gain points for each player you finished ahead of, and lose points for each one who finished ahead of you;
   beating a stronger player is worth more, losing to a weaker one costs more. */
(function (root) {
  'use strict';
  const START = 1000, STEP = 50, K = 32, FLOOR = 100;
  const prog = p => p.laps * 40 + (p.pos - 1);
  const level = r => Math.max(1, Math.floor((Math.round(r) - START) / STEP) + 1);
  const levelStart = L => START + (L - 1) * STEP;
  const toNext = r => (r < START ? 0 : (Math.round(r) - levelStart(level(r))) / STEP); // 0..1 of the way to the next level
  function order(st) { // finishing order: the winner, then by progress
    return st.players.slice().sort((a, b) => ((b.id === st.winner) - (a.id === st.winner)) || (prog(b) - prog(a))).map(p => p.id);
  }
  function placeScore(st, a, b) { // 1 if a finished ahead of b, 0 if behind, 0.5 for a tie
    if (a === st.winner) return 1; if (b === st.winner) return 0;
    const pa = prog(st.players.find(p => p.id === a)), pb = prog(st.players.find(p => p.id === b));
    return pa > pb ? 1 : pa < pb ? 0 : 0.5;
  }
  const expect = (r, o) => 1 / (1 + Math.pow(10, (o - r) / 400));
  // points change for `me`; ratings: { id: points } for everyone in the game (unknown players count as 1000)
  function change(st, ratings, me) {
    const ids = st.players.map(p => p.id), r = ratings[me] != null ? ratings[me] : START;
    if (ids.length < 2) return 0;
    let d = 0;
    for (const o of ids) if (o !== me) d += placeScore(st, me, o) - expect(r, ratings[o] != null ? ratings[o] : START);
    return K * d / (ids.length - 1);
  }
  function worst(ids, ratings, me) { // as if you finished last (used while a game is going on, so leaving early counts as a loss)
    const r = ratings[me] != null ? ratings[me] : START;
    if (ids.length < 2) return 0;
    let d = 0;
    for (const o of ids) if (o !== me) d -= expect(r, ratings[o] != null ? ratings[o] : START);
    return K * d / (ids.length - 1);
  }
  const clamp = r => Math.max(FLOOR, Math.round(r));
  const api = { START, STEP, level, levelStart, toNext, order, change, worst, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MercyRank = api;
})(this);
