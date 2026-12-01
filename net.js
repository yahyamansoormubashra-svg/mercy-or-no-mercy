/* MERCY online rooms: one player hosts (their device runs the game), everyone else joins with the room code.
   Transports: PeerJS (public website), the Claude page's "room" capability, BroadcastChannel (testing in one browser). */
(function (root) {
  'use strict';
  const PREFIX = 'mercyboardgame-';
  const PEER_URLS = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'];
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); });
  }
  async function loadPeer() {
    if (root.Peer) return;
    for (const u of PEER_URLS) { try { await loadScript(u); if (root.Peer) return; } catch (e) { /* try the next copy */ } }
    throw new Error("Couldn't load the online connection. Check your internet and try again.");
  }
  const inClaude = () => !!(root.claude && typeof root.claude.use === 'function');
  const forcedBC = () => { try { return new URLSearchParams(location.search).get('net') === 'bc'; } catch (e) { return false; } };
  function kind() { return forcedBC() ? 'bc' : inClaude() ? 'room' : 'peer'; }
  const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

  // ---------- PeerJS: real peer-to-peer connections between browsers
  async function peerHost(code, h) {
    await loadPeer();
    const conns = {};
    const peer = new root.Peer(PREFIX + code, { debug: 0 });
    await withTimeout(new Promise((res, rej) => {
      peer.on('open', () => res());
      peer.on('error', e => rej(new Error(e && e.type === 'unavailable-id' ? 'That room code is taken. Try again.' : "Couldn't open the room (" + ((e && e.type) || 'network') + ').')));
    }), 15000, "Couldn't reach the online server. Check your internet.");
    peer.on('connection', conn => {
      conn.on('open', () => { conns[conn.peer] = conn; h.onJoin(conn.peer); });
      conn.on('data', d => { if (d && typeof d === 'object') h.onMsg(conn.peer, d); });
      const gone = () => { if (conns[conn.peer]) { delete conns[conn.peer]; h.onLeave(conn.peer); } };
      conn.on('close', gone); conn.on('error', gone);
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
    peer.on('error', () => { });
    return {
      send: (to, m) => { const c = conns[to]; if (c && c.open) { try { c.send(m); } catch (e) { } } },
      ids: () => Object.keys(conns),
      close: () => { try { peer.destroy(); } catch (e) { } }
    };
  }
  async function peerJoin(code, h) {
    await loadPeer();
    const peer = new root.Peer(undefined, { debug: 0 });
    let conn = null, closed = false;
    const done = reason => { if (!closed) { closed = true; h.onClose(reason); } };
    await withTimeout(new Promise((res, rej) => {
      peer.on('error', e => rej(new Error(e && e.type === 'peer-unavailable' ? 'No room with that code. Check the code and that the host is still in the room.' : "Couldn't connect (" + ((e && e.type) || 'network') + ').')));
      peer.on('open', () => {
        conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => res());
        conn.on('data', d => { if (d && typeof d === 'object') h.onMsg(d); });
        conn.on('close', () => done('The connection to the host was lost.'));
        conn.on('error', () => done('The connection to the host was lost.'));
      });
    }), 20000, "Couldn't connect to the room. Check the code and your internet.");
    peer.on('error', e => { if (e && (e.type === 'peer-unavailable' || e.type === 'network')) done('The host left the room.'); });
    return {
      send: m => { if (conn && conn.open) { try { conn.send(m); } catch (e) { } } },
      close: () => { closed = true; try { peer.destroy(); } catch (e) { } }
    };
  }

  // ---------- shared-bus rooms (Claude page room, or BroadcastChannel): everyone hears everything,
  // so messages carry from/to, clients ping, the host sends heartbeats, and people who go quiet are counted as gone.
  async function openBus(code) {
    if (kind() === 'bc') {
      const ch = new BroadcastChannel(PREFIX + code);
      return { post: o => ch.postMessage(o), listen: fn => { ch.onmessage = e => fn(e.data); }, close: () => ch.close() };
    }
    const room = await withTimeout(root.claude.use('room'), 12000, 'Online rooms are not available here.');
    if (!room) throw new Error('Online rooms are not available here. Ask the owner of this page to share it with you.');
    const g = await room.join(PREFIX + code);
    const pick = (a, b) => (a && a.mg) ? a : (a && a.data && a.data.mg) ? a.data : (b && b.mg) ? b : (a && a.payload && a.payload.mg) ? a.payload : null;
    return {
      post: o => { try { g.emit('m', o); } catch (e) { } },
      listen: fn => g.on('m', (a, b) => { const o = pick(a, b); if (o) fn(o); }),
      close: () => { try { g.leave(); } catch (e) { } }
    };
  }
  async function busHost(code, h) {
    const bus = await openBus(code), seen = {}, me = 'H';
    bus.listen(o => {
      if (!o || o.mg !== 1 || o.to !== me || o.from === me) return;
      const fresh = !seen[o.from]; seen[o.from] = Date.now();
      if (fresh) h.onJoin(o.from);
      if (o.body && o.body.k !== 'ping') h.onMsg(o.from, o.body);
    });
    const hb = setInterval(() => {
      bus.post({ mg: 1, from: me, to: '*', body: { k: 'hb' } });
      for (const id in seen) if (Date.now() - seen[id] > 16000) { delete seen[id]; h.onLeave(id); }
    }, 4000);
    return {
      send: (to, m) => bus.post({ mg: 1, from: me, to, body: m }),
      ids: () => Object.keys(seen),
      close: () => { clearInterval(hb); bus.close(); }
    };
  }
  async function busJoin(code, h, cid) {
    const bus = await openBus(code);
    let hostSeen = 0, closed = false, ok = false;
    const done = r => { if (!closed) { closed = true; clearInterval(t); bus.close(); h.onClose(r); } };
    bus.listen(o => {
      if (!o || o.mg !== 1 || o.from !== 'H' || (o.to !== cid && o.to !== '*')) return;
      hostSeen = Date.now(); ok = true;
      if (o.body && o.body.k !== 'hb') h.onMsg(o.body);
    });
    const send = m => bus.post({ mg: 1, from: cid, to: 'H', body: m });
    const t = setInterval(() => { send({ k: 'ping' }); if (ok && Date.now() - hostSeen > 20000) done('The host left the room.'); }, 4000);
    send({ k: 'ping' });
    await withTimeout(new Promise(res => { const w = setInterval(() => { if (ok) { clearInterval(w); res(); } else send({ k: 'ping' }); }, 700); }), 15000,
      'No room with that code. Check the code and that the host is still in the room.').catch(e => { clearInterval(t); bus.close(); throw e; });
    return { send, close: () => { closed = true; clearInterval(t); bus.close(); } };
  }

  // ---------- matchmaking with people around the world (public website only).
  // Each group ("pool": a match size and a skill band, or a match size and "anyone") has a few numbered "signposts" on
  // the free PeerJS server. Whoever holds a signpost is waiting for players: they answer anyone who asks with their room
  // code and whether there's still space. Taking a free signpost makes you the one who waits; the server only lets one
  // person hold each signpost, so two people can't both take it.
  const MM_SLOTS = 4;
  const mmId = (pool, slot) => PREFIX + 'mm2-' + pool + '-s' + slot;
  async function mmClaim(pool, slot, onAsk) {
    await loadPeer();
    const peer = new root.Peer(mmId(pool, slot), { debug: 0 });
    let got;
    try {
      got = await withTimeout(new Promise((res, rej) => {
        peer.on('open', () => res(true));
        peer.on('error', e => { if (e && e.type === 'unavailable-id') res(false); else rej(new Error("Couldn't reach the online server. Check your internet.")); });
      }), 15000, "Couldn't reach the online server. Check your internet.");
    } catch (e) { try { peer.destroy(); } catch (x) { } throw e; }
    if (!got) { try { peer.destroy(); } catch (x) { } return null; }
    peer.on('connection', conn => {
      conn.on('data', async d => {
        if (!d || d.k !== 'mmq') return;
        let rep; try { rep = await onAsk(); } catch (e) { rep = null; }
        try { conn.send(Object.assign({ k: 'mma', open: false }, rep || {})); } catch (e) { }
      });
    });
    peer.on('disconnected', () => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { } });
    peer.on('error', () => { });
    return { close: () => { try { peer.destroy(); } catch (e) { } } };
  }
  let asker = null;
  async function getAsker() {
    if (asker && !asker.destroyed && asker.open) return asker;
    await loadPeer();
    const p = new root.Peer(undefined, { debug: 0 });
    await withTimeout(new Promise((res, rej) => {
      p.on('open', () => res());
      p.on('error', e => { if (!p.open) rej(new Error("Couldn't reach the online server. Check your internet.")); });
    }), 15000, "Couldn't reach the online server. Check your internet.").catch(e => { try { p.destroy(); } catch (x) { } throw e; });
    p.on('disconnected', () => { try { if (!p.destroyed) p.reconnect(); } catch (e) { } });
    asker = p; return p;
  }
  function mmAskMany(pool, slots, ms) { // ask several signposts at once -> { slot: answer } for the ones that answered in time
    return getAsker().then(p => new Promise(res => {
      const out = {}, conns = {}; let left = slots.length, done = false;
      const finish = () => {
        if (done) return; done = true; clearTimeout(t); clearTimeout(soon);
        try { p.off('error', onErr); } catch (e) { }
        for (const s in conns) { try { conns[s].close(); } catch (e) { } }
        res(out);
      };
      let soon = 0;
      const settle = (s, v) => {
        if (done || s in out) return; out[s] = v || null;
        if (--left <= 0) return finish();
        if (v && v.open && !soon) soon = setTimeout(finish, 400); // found a match with space: don't wait for the slow ones
      };
      const onErr = e => { // "Could not connect to peer <id>": nobody holds that signpost
        if (!e || e.type !== 'peer-unavailable') return;
        const m = /peer (\S+)$/.exec(String(e.message || ''));
        if (m) for (const s of slots) if (mmId(pool, s) === m[1]) settle(s, null);
      };
      p.on('error', onErr);
      const t = setTimeout(finish, ms);
      for (const s of slots) {
        let c;
        try { c = p.connect(mmId(pool, s), { reliable: true, serialization: 'json' }); } catch (e) { settle(s, null); continue; }
        conns[s] = c;
        c.on('open', () => { try { c.send({ k: 'mmq' }); } catch (e) { settle(s, null); } });
        c.on('data', d => { if (d && d.k === 'mma') settle(s, d); });
        c.on('close', () => settle(s, null));
        c.on('error', () => settle(s, null));
      }
      if (!slots.length) finish();
    }));
  }
  function mmDone() { if (asker) { try { asker.destroy(); } catch (e) { } asker = null; } }

  root.MercyNet = {
    kind,
    resendNeeded: () => kind() !== 'peer',
    host: (code, h) => (kind() === 'peer' ? peerHost(code, h) : busHost(code, h)),
    join: (code, h, cid) => (kind() === 'peer' ? peerJoin(code, h) : busJoin(code, h, cid)),
    newId: rid,
    mm: { slots: MM_SLOTS, claim: mmClaim, askMany: mmAskMany, done: mmDone }
  };
})(this);
