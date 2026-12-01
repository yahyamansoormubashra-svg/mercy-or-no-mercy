/* MERCY animations that sit on top of the game: the big MERCY! / NO MERCY! flash, cards flying to the middle of the board,
   money flying to the winner, and the Level up / Level down shows. They never block a tap on the game underneath,
   except the level show, which you tap to close. */
(function (root) {
  'use strict';
  const calm = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const center = r => [r.left + r.width / 2, r.top + r.height / 2];

  // Big words across the screen. kind: 'mercy' (gold) or 'nomercy' (red), and add ' small' for a quicker, smaller one.
  function flash(text, kind) {
    const f = el('div', 'fx-flash ' + (kind || 'mercy'));
    f.setAttribute('aria-hidden', 'true');
    f.appendChild(el('b', null, '')).textContent = text;
    document.body.appendChild(f);
    if (/nomercy/.test(kind || '')) { const g = document.querySelector('.board'); if (g && !calm()) { g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); setTimeout(() => g.classList.remove('shake'), 600); } }
    setTimeout(() => f.remove(), /small/.test(kind || '') ? 1300 : 1900);
  }

  // A card flies from where it was played to the middle of the board, gets big for a moment, then fades away.
  function flyCard(src, from, to) {
    if (!from || !to || calm()) return;
    const w = Math.max(40, Math.min(from.width || 60, 110)), h = w * 477 / 320;
    const img = el('img', 'fx-card'); img.src = src; img.alt = '';
    Object.assign(img.style, { left: (from.left + (from.width || w) / 2 - w / 2) + 'px', top: (from.top + (from.height || h) / 2 - h / 2) + 'px', width: w + 'px', height: h + 'px' });
    document.body.appendChild(img);
    const [fx, fy] = [from.left + (from.width || w) / 2, from.top + (from.height || h) / 2], [tx, ty] = center(to);
    const s = Math.max(1, Math.min(2.4, (to.width * 0.26) / w)), dx = tx - fx, dy = ty - fy, rot = rnd(-8, 8);
    const a = img.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(${rot}deg)`, opacity: 1, offset: 0.38 },
      { transform: `translate(${dx}px,${dy}px) scale(${s * 1.04}) rotate(${rot}deg)`, opacity: 1, offset: 0.78 },
      { transform: `translate(${dx}px,${dy + 30}px) scale(${s * 0.7}) rotate(${rot * 2}deg)`, opacity: 0 }
    ], { duration: 1250, easing: 'cubic-bezier(.25,.8,.3,1)' });
    a.onfinish = () => img.remove(); a.oncancel = () => img.remove();
  }

  // Money, gold bars and diamonds fly in from the edges of the screen to the winner's piece.
  function coinsTo(to, imgs, n) {
    if (!to) return 0;
    n = calm() ? 0 : (n || 26);
    const [tx, ty] = center(to), W = root.innerWidth, H = root.innerHeight;
    for (let i = 0; i < n; i++) {
      const side = i % 4, x0 = side === 0 ? -40 : side === 1 ? W + 40 : rnd(0, W), y0 = side === 2 ? -40 : side === 3 ? H + 40 : rnd(0, H);
      const img = el('img', 'fx-coin'); img.src = imgs[i % imgs.length]; img.alt = '';
      const size = rnd(30, 48);
      Object.assign(img.style, { left: (x0 - size / 2) + 'px', top: (y0 - size / 2) + 'px', width: size + 'px', height: size + 'px' });
      document.body.appendChild(img);
      const dx = tx - x0, dy = ty - y0, mx = dx * 0.5 + rnd(-140, 140), my = dy * 0.5 - rnd(80, 220), spin = rnd(-540, 540);
      const a = img.animate([
        { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 0 },
        { transform: `translate(${mx}px,${my}px) rotate(${spin / 2}deg) scale(1.15)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin}deg) scale(.45)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin}deg) scale(.2)`, opacity: 0 }
      ], { duration: rnd(900, 1300), delay: i * 38, easing: 'cubic-bezier(.4,.1,.5,1)', fill: 'backwards' });
      a.onfinish = () => img.remove(); a.oncancel = () => img.remove();
    }
    return 1300 + n * 38;
  }

  // Coins falling behind the "wins!" box.
  function coinRain(box, imgs) {
    if (!box || calm()) return;
    const wrap = el('div', 'fx-rain'); wrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 22; i++) {
      const img = el('img'); img.src = imgs[i % imgs.length]; img.alt = '';
      Object.assign(img.style, { left: rnd(0, 96) + '%', width: rnd(18, 34) + 'px', animationDelay: rnd(0, 2.2) + 's', animationDuration: rnd(2.2, 3.6) + 's' });
      wrap.appendChild(img);
    }
    box.prepend(wrap);
  }

  // Counts a number up or down inside an element, e.g. +0 … +16.
  function countUp(e, from, to, ms, fmt) {
    if (!e) return;
    fmt = fmt || (v => String(v));
    if (calm()) { e.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / ms), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); e.textContent = fmt(v); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // The Level up / Level down show. o = { up, from, to, tierFrom, tierTo, badgeFrom, badgeTo, points, bar0, bar1 } -> closes on a tap or by itself.
  function level(o) {
    return new Promise(done => {
      const up = !!o.up, word = up ? 'LEVEL UP!' : 'LEVEL DOWN';
      const letters = word.split('').map((c, i) => `<span style="animation-delay:${0.25 + i * 0.05}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
      const tier = o.tierTo !== o.tierFrom ? `<p class="lvfx-tier">${up ? 'You reached' : 'Back to'} <b>${o.tierToName}</b>!</p>` : '';
      const sub = up ? 'Keep winning to climb higher!' : 'Win your next game to climb back up!';
      const box = el('div', 'lvfx ' + (up ? 'up' : 'down'));
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', (up ? 'Level up to ' : 'Level down to ') + o.to);
      box.innerHTML = `${up ? '<div class="lvfx-rays"></div>' : '<div class="lvfx-gloom"></div>'}
        <div class="lvfx-in">
          <h2 class="lvfx-word">${letters}</h2>
          <div class="lvfx-badges">
            <div class="lvfx-old">${o.badgeFrom}${up ? '' : '<i class="crack"></i>'}</div>
            <div class="lvfx-new">${o.badgeTo}</div>
          </div>
          ${tier}
          <div class="mmbar lvfx-bar"><i style="width:${o.bar0}%"></i></div>
          <p class="lvfx-pts"><b class="${o.points >= 0 ? 'up' : 'down'}">${o.points >= 0 ? '+' : '−'}<span class="lvfx-n">0</span> points</b> · ${sub}</p>
          <p class="small">Tap to continue</p>
        </div>`;
      if (up && !calm()) for (let i = 0; i < 26; i++) {
        const s = el('i', 'lvfx-spark'), ang = (i / 26) * Math.PI * 2, dist = rnd(120, 260);
        s.style.setProperty('--x', Math.cos(ang) * dist + 'px'); s.style.setProperty('--y', Math.sin(ang) * dist + 'px'); s.style.animationDelay = rnd(0.55, 0.8) + 's';
        box.querySelector('.lvfx-in').appendChild(s);
      }
      document.body.appendChild(box);
      countUp(box.querySelector('.lvfx-n'), 0, Math.abs(o.points), 900);
      setTimeout(() => { const b = box.querySelector('.lvfx-bar i'); if (b) b.style.width = o.bar1 + '%'; }, 900);
      let closed = false;
      const close = () => { if (closed) return; closed = true; box.classList.add('bye'); setTimeout(() => { box.remove(); done(); }, 350); };
      box.addEventListener('click', close);
      setTimeout(close, 5200);
    });
  }

  root.MercyFX = { flash, flyCard, coinsTo, coinRain, countUp, level, calm };
})(this);
