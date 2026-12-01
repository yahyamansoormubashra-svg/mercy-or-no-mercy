/* MERCY tutorial: a short practice game against Coach Hoot, who explains each part of the game as it happens.
   Your cards and the coach's cards are picked in advance, so every lesson happens in the same order:
   number cards and Blue Portals, Setback, Revive, Swap, No Mercy and Prison, Escape, Interrupt, and Flip. */
(function (root) {
  'use strict';
  const E = root.MercyEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const ME = 'U', COACH = 'C';
  const LOSES_TO = { rock: 'scissors', paper: 'rock', scissors: 'paper' }; // the coach lets you win rock paper scissors
  // need: what you have to do before the next step ('next' = tap the button). coach: the card the coach plays when you tap OK.
  const STEPS = [
    { say: "Hi, I'm Coach Hoot! Let's play a quick practice game, just you and me. To win MERCY, you go all the way round the board, past space 40, three times.", need: 'next', btn: "Let's go!" },
    { say: 'First, everyone votes on which side of the board faces up. The gold Mercy side has more number cards. The red No Mercy side is full of attacks. Vote for Mercy!', need: 'vote', hint: 'Tap the gold Mercy side.' },
    { say: 'Rock paper scissors decides who goes first. Pick one!', need: 'rps', hint: 'Pick rock, paper or scissors.' },
    { say: 'You won, so you go first! Tap your 1 card to see what it does, then tap Play.', need: { play: 'n1' }, hint: 'Tap the 1 card, then tap Play.' },
    { say: 'Whoosh! Space 2 is a Blue Portal. It zooms you forward to the next Blue Portal, on space 7.', need: 'next' },
    { say: "My turn. I'm playing Setback on you: it moves a player back 5 spaces. Sorry!", need: 'next', coach: { kind: 'setback', target: ME }, btn: 'OK' },
    { say: "Ouch, back to space 2! Getting moved back doesn't count as landing, so the Blue Portal there does nothing.", need: 'next' },
    { say: 'Revive cancels the last bad thing that happened to you. Play your Revive card!', need: { play: 'revive' }, hint: 'Tap the Revive card, then tap Play.' },
    { say: "You're back on space 7. My turn: I'm playing a 6.", need: 'next', coach: { kind: 'n6' }, btn: 'OK' },
    { say: "I landed on a Blue Portal too, and zoomed to space 10. Now I'm ahead of you!", need: 'next' },
    { say: 'Swap switches places with another player. Play Swap on me to jump ahead!', need: { play: 'swap', target: COACH }, hint: 'Tap Swap, pick Coach Hoot, then tap Play.' },
    { say: 'Sneaky! My turn: No Mercy sends any player straight to Prison.', need: 'next', coach: { kind: 'no_mercy', target: ME }, btn: 'OK' },
    { say: "You're in Prison! You'd miss your next 5 turns… unless you play Escape. Play it now!", need: { play: 'escape' }, hint: 'Tap the Escape card, then tap Play.' },
    { say: "You're free! Now it's my turn… but you have an Interrupt card. It lets you cut in before someone plays. Tap Interrupt!", need: 'interrupt', hint: 'Tap the red Interrupt button.' },
    { say: 'You cut in! Now play your 6.', need: { play: 'n6' }, hint: 'Tap the 6 card, then tap Play.' },
    { say: 'Another Blue Portal, all the way to space 19! Now it goes back to my turn.', need: 'next' },
    { say: "Watch this! Flip turns the board over. Everyone hands back their cards and gets new ones from the other side's deck.", need: 'next', coach: { kind: 'flip' }, btn: 'OK' },
    { say: "This is the No Mercy side: fewer number cards and lots of attacks. That's everything! Remember: get past space 40 three times to win.", need: 'done' }
  ];
  const byId = (st, id) => st.players.find(p => p.id === id);
  function newGame(me, seed) { // me: { name, piece }
    const st = E.newGame('tut', seed);
    E.addPlayer(st, { id: ME, name: me.name || 'Player', piece: me.piece });
    E.addPlayer(st, { id: COACH, name: 'Coach Hoot', piece: ['trophy', 'crown', 'diamond'].find(x => x !== st.players[0].piece) });
    E.apply(st, ME, { t: 'start' });
    st.human = ME; st.tut = 0;
    return st;
  }
  function dealHands(st) { // the cards for the lessons, instead of a random deal
    const used = new Set();
    const take = k => { const id = Object.keys(E.CARD).find(c => E.CARD[c].side === st.side && E.CARD[c].kind === k && !used.has(c)); used.add(id); return id; };
    byId(st, ME).hand = ['n1', 'revive', 'swap', 'escape', 'interrupt', 'n6'].map(take);
    byId(st, COACH).hand = ['setback', 'n6', 'no_mercy', 'flip', 'n2', 'n3', 'n4'].map(take);
    st.played = [];
    st.log.forEach(l => { if (l.e && l.e.deal) l.t = 'Cards dealt.'; });
  }
  const step = st => STEPS[st.tut] || null;
  function allows(st, a) { // is this what the coach asked for?
    const s = step(st), n = s && s.need;
    if (!n || !a) return false;
    if (a.t === 'vote') return n === 'vote' && a.side === 'mercy';
    if (a.t === 'rps') return n === 'rps';
    if (a.t === 'interrupt') return n === 'interrupt';
    if (a.t === 'play') return typeof n === 'object' && !!E.CARD[a.card] && E.CARD[a.card].kind === n.play && (!n.target || a.target === n.target);
    return false;
  }
  function afterYou(st, a) { // the coach's side of a vote or rock paper scissors, then on to the next step
    const s = step(st);
    if (s.need === 'vote') { E.apply(st, COACH, { t: 'vote', side: 'mercy' }); dealHands(st); }
    else if (s.need === 'rps') E.apply(st, COACH, { t: 'rps', shape: LOSES_TO[a.shape] });
    st.tut++;
  }
  function coachMove(st) { // the card the coach plays at this step (or null)
    const s = step(st); if (!s || !s.coach) return null;
    const c = byId(st, COACH).hand.find(x => E.CARD[x].kind === s.coach.kind);
    return c ? { t: 'play', card: c, target: s.coach.target } : null;
  }
  const want = st => { const s = step(st); return s && typeof s.need === 'object' ? s.need : null; };
  const api = { STEPS, ME, COACH, newGame, dealHands, step, allows, afterYou, coachMove, want };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MercyTutorial = api;
})(this);
