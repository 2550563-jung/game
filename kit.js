// 게임 모음 공용 도구 v2
// 위쪽 막대, 시작 화면, 카운트다운, 일시정지, 음소거, 결과 창, 최고 기록, 온라인 랭킹,
// 효과음(Kit.sfx), 캔버스 효과(g.fx: 파티클·떠오르는 글자·흔들림·번쩍임), DOM 효과(Kit.pop, Kit.confetti).
// 쓰는 법: <script src="../hub.js"></script><script src="../kit.js"></script> 다음에
//   Kit.setup({ game, title, emoji, help, tips:[...], unit, lowBetter, noScore, countdown, pausable, onStart(){...}, onPause(p){} })
//   게임이 끝나면 Kit.over(점수, 메모, {stats:[['이름','값'],...]})
(function () {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  const startDark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = startDark ? 'dark' : 'light';

  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Jua&display=swap';
  document.head.append(font);

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let opt = null;
  const bestKey = () => 'best:' + opt.game;
  function best() { const v = ls.get(bestKey()); return v === null ? null : Number(v); }
  const better = (a, b) => b === null || (opt.lowBetter ? a < b : a > b);
  const fmt = v => v === null || v === undefined ? '-' : Number(v).toLocaleString('ko-KR') + (opt.unit || '');
  const playsKey = () => 'plays:' + opt.game;

  /* ---------------- 소리 ---------------- */
  let ac = null, master = null, noiseBuf = null;
  let muted = ls.get('kit-mute') === '1';
  function audio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = muted ? 0 : 0.55;
        const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ac = null; }
    }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  addEventListener('pointerdown', () => audio(), { once: true, capture: true });
  addEventListener('keydown', () => audio(), { once: true, capture: true });
  // 음 하나: f 주파수(또는 [시작,끝]), ms 길이, type 파형, vol 크기, delay 지연(ms)
  function tone(f, ms, type, vol, delay) {
    const a = audio(); if (!a || muted) return;
    const t0 = a.currentTime + (delay || 0) / 1000, dur = (ms || 120) / 1000;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f[1]), t0 + dur); }
    else o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(ms, vol, freq, delay, q) {
    const a = audio(); if (!a || muted) return;
    const t0 = a.currentTime + (delay || 0) / 1000, dur = (ms || 200) / 1000;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 1200, t0); f.Q.value = q || 0.7;
    f.frequency.exponentialRampToValueAtTime(Math.max(60, (freq || 1200) * 0.25), t0 + dur);
    g.gain.setValueAtTime(vol || 0.3, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(master); s.start(t0); s.stop(t0 + dur);
  }
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // 효과음 모음. p는 음 높이 단계(콤보 등)
  const SFX = {
    tap: () => tone(660, 50, 'triangle', 0.15),
    click: () => tone(1200, 25, 'square', 0.06),
    pop: p => { tone([500 + (p || 0) * 60, 1100 + (p || 0) * 80], 90, 'sine', 0.25); },
    coin: p => { const b = 76 + (p || 0); tone(NOTE(b), 70, 'square', 0.1); tone(NOTE(b + 7), 160, 'square', 0.1, 65); },
    good: p => { const b = 72 + (p || 0); tone(NOTE(b), 90, 'triangle', 0.2); tone(NOTE(b + 4), 90, 'triangle', 0.2, 70); tone(NOTE(b + 7), 160, 'triangle', 0.2, 140); },
    bad: () => { tone([300, 120], 260, 'sawtooth', 0.12); },
    error: () => { tone(180, 90, 'square', 0.1); tone(140, 140, 'square', 0.1, 100); },
    hit: () => { noise(90, 0.35, 2500); tone([220, 80], 90, 'square', 0.12); },
    boom: () => { noise(600, 0.6, 900, 0, 1); tone([120, 35], 500, 'sine', 0.5); },
    shoot: () => { noise(70, 0.25, 4000); tone([900, 200], 90, 'square', 0.07); },
    gun: () => { noise(160, 0.55, 3000, 0, 1.2); tone([180, 50], 140, 'square', 0.2); },
    laser: () => tone([1400, 300], 120, 'sawtooth', 0.08),
    jump: () => tone([300, 700], 140, 'square', 0.08),
    whoosh: () => noise(220, 0.18, 3000, 0, 2),
    clang: () => { tone(NOTE(88), 400, 'triangle', 0.18); tone(NOTE(95), 300, 'sine', 0.1); noise(60, 0.3, 6000); },
    power: () => { [0, 4, 7, 12, 16].forEach((n, i) => tone(NOTE(67 + n), 90, 'square', 0.08, i * 55)); },
    levelup: () => { [0, 4, 7, 12].forEach((n, i) => tone(NOTE(72 + n), 140, 'triangle', 0.2, i * 90)); },
    win: () => { [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone(NOTE(67 + n), 160, 'triangle', 0.18, i * 110)); },
    lose: () => { [7, 4, 0, -5].forEach((n, i) => tone(NOTE(62 + n), 220, 'triangle', 0.18, i * 170)); },
    tick: () => tone(1800, 20, 'square', 0.05),
    count: () => tone(NOTE(72), 120, 'triangle', 0.2),
    go: () => tone(NOTE(84), 280, 'triangle', 0.22),
    splash: () => { noise(400, 0.35, 1800, 0, 0.5); tone([600, 200], 200, 'sine', 0.08); },
    break: () => { noise(250, 0.4, 5000, 0, 3); tone([1600, 600], 120, 'square', 0.05); },
    combo: p => tone(NOTE(72 + Math.min(24, (p || 0) * 2)), 120, 'square', 0.1),
  };
  function sfx(name, p) { try { SFX[name] && SFX[name](p); } catch (e) {} }
  // 예전 게임의 beep 호출도 풍성한 소리로: 높이·파형을 보고 알맞은 효과음으로 바꾼다
  function beep(freq, ms, type) {
    ms = ms || 120;
    if (type === 'sawtooth' && freq < 260) { sfx(ms >= 250 ? 'lose' : 'bad'); vibrate(ms >= 250 ? 120 : 40); return; }
    if (freq <= 160) { sfx('hit'); vibrate(25); return; }
    if (freq >= 1000 && ms >= 120) { sfx('good'); return; }
    if (freq >= 700) { sfx('coin', Math.round((freq - 700) / 120)); return; }
    tone(freq, ms, type || 'triangle', 0.16); tone(freq * 2, ms * .6, 'sine', 0.05);
  }
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
  function setMute(m) {
    muted = m; ls.set('kit-mute', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 0.55;
    const b = document.getElementById('kit-mute'); if (b) { b.textContent = m ? '🔇' : '🔊'; b.setAttribute('aria-label', m ? '소리 켜기' : '소리 끄기'); }
  }

  /* ---------------- 화면 틀 ---------------- */
  let playing = false, paused = false;
  function setup(o) {
    opt = o;
    document.title = o.title + ' · 정우의 게임';
    { const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = '../icons/' + o.game + '.svg'; document.head.appendChild(l); }
    const top = document.createElement('header');
    top.className = 'kit-top';
    top.innerHTML = `<a class="kit-ib" href="../" aria-label="게임 목록으로">‹</a>
      <img class="kit-ico" src="../icons/${esc(o.game)}.svg" alt=""><h1>${esc(o.title)}</h1>
      <div class="kit-stat" id="kit-stat"></div>
      <button class="kit-ib" id="kit-mute" aria-label="소리">🔊</button>
      ${o.pausable === false ? '' : '<button class="kit-ib" id="kit-pause" aria-label="일시정지" hidden>❚❚</button>'}`;
    document.body.prepend(top);
    const over = document.createElement('div');
    over.className = 'kit-over'; over.id = 'kit-over'; over.hidden = true;
    document.body.append(over);
    const bg = document.createElement('div'); bg.className = 'kit-bgfx'; document.body.prepend(bg);
    setMute(muted);
    document.getElementById('kit-mute').onclick = () => { audio(); setMute(!muted); };
    const pb = document.getElementById('kit-pause');
    if (pb) pb.onclick = () => pause(!paused);
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !paused && opt.pausable !== false) pause(true); });
    addEventListener('keydown', e => {
      if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && playing && opt.pausable !== false) { e.preventDefault(); pause(!paused); }
      else if ((e.key === 'Enter' || e.key === ' ') && document.getElementById('kit-go') && !playing) { e.preventDefault(); document.getElementById('kit-go').click(); }
      else if (e.key === 'Enter' && !over.hidden && document.getElementById('kit-again')) { e.preventDefault(); document.getElementById('kit-again').click(); }
    });
    if (!o.noScore) stat('최고', fmt(best()));
    showStart();
  }
  const stats = {};
  function stat(label, value) {
    const box = document.getElementById('kit-stat');
    if (!stats[label]) {
      const s = document.createElement('span');
      s.innerHTML = `<i>${esc(label)}</i><b></b>`;
      box.append(s);
      stats[label] = s.querySelector('b');
    }
    const b = stats[label], v = String(value);
    if (b.textContent !== v) { b.textContent = v; if (label !== '최고') { b.classList.remove('kit-bump'); void b.offsetWidth; b.classList.add('kit-bump'); } }
  }
  function showStart() {
    playing = false; showPauseBtn(false);
    const stage = document.getElementById('stage');
    const b = best(), plays = Number(ls.get(playsKey()) || 0);
    const tips = (opt.tips || []).map(t => `<li>${esc(t)}</li>`).join('');
    stage.innerHTML = `<div class="kit-start">
      <div class="kit-hero"><img src="../icons/${esc(opt.game)}.svg" alt=""></div>
      <h2>${esc(opt.title)}</h2>
      <p class="kit-help">${esc(opt.help)}</p>
      ${tips ? `<ul class="kit-tips">${tips}</ul>` : ''}
      ${opt.noScore ? '' : `<div class="kit-chips"><span>🏆 내 최고 <b>${fmt(b)}</b></span><span>🎮 ${plays.toLocaleString('ko-KR')}판</span></div>`}
      <button class="kit-btn kit-go" id="kit-go">▶ 시작하기</button>
      <small class="kit-hint">Enter 키로도 시작 · P 키로 일시정지</small>
    </div>`;
    document.getElementById('kit-go').onclick = () => begin();
  }
  function begin() {
    audio(); sfx('tap');
    const stage = document.getElementById('stage');
    stage.innerHTML = '';
    ls.set(playsKey(), Number(ls.get(playsKey()) || 0) + 1);
    if (opt.countdown) {
      const c = document.createElement('div'); c.className = 'kit-count'; document.body.append(c);
      let n = 3; playing = true; paused = true;
      opt.onStart();
      const step = () => {
        c.textContent = n || 'GO!'; c.classList.remove('kit-countin'); void c.offsetWidth; c.classList.add('kit-countin');
        sfx(n ? 'count' : 'go');
        if (n-- > 0) setTimeout(step, 650); else setTimeout(() => { c.remove(); paused = false; showPauseBtn(true); }, 450);
      };
      step();
    } else { playing = true; paused = false; showPauseBtn(true); opt.onStart(); }
  }
  function showPauseBtn(v) { const pb = document.getElementById('kit-pause'); if (pb) pb.hidden = !v; }
  function pause(p) {
    if (!playing || p === paused) return;
    paused = p;
    let box = document.getElementById('kit-pausebox');
    if (p) {
      if (!box) {
        box = document.createElement('div'); box.id = 'kit-pausebox'; box.className = 'kit-over';
        box.innerHTML = `<div class="kit-card kit-pop"><h2>일시정지</h2><p>잠깐 쉬어 가요</p>
          <div class="kit-col"><button class="kit-btn" id="kit-resume">▶ 계속하기</button>
          <button class="kit-btn sub" id="kit-restart">↻ 처음부터</button><a class="kit-btn sub" href="../">게임 목록</a></div></div>`;
        document.body.append(box);
        document.getElementById('kit-resume').onclick = () => pause(false);
        document.getElementById('kit-restart').onclick = () => { box.remove(); paused = false; playing = false; loopId++; begin(); };
      }
    } else if (box) box.remove();
    opt.onPause && opt.onPause(p);
  }

  /* ---------------- 결과 창 ---------------- */
  async function over(score, note, extra) {
    if (!playing && score === undefined) return;
    playing = false; paused = false; showPauseBtn(false);
    const box = document.getElementById('kit-over');
    const old = best();
    const isBest = score !== null && (old === null ? (opt.lowBetter || score > 0) : better(score, old));
    if (isBest) { ls.set(bestKey(), score); stat('최고', fmt(score)); }
    const who = window.Hub && Hub.user();
    const st = (extra && extra.stats) || [];
    box.innerHTML = `<div class="kit-card kit-pop">
      <div class="kit-medal">${isBest ? '🏆' : score === null ? '🎮' : '⭐'}</div>
      <h2>${isBest ? '새 최고 기록!' : '게임 끝'}</h2>
      ${score === null ? '' : `<div class="kit-big" id="kit-big">0</div>`}
      ${!isBest && old !== null && score !== null ? `<p class="kit-sub">내 최고 ${fmt(old)}</p>` : ''}
      ${note ? `<p>${esc(note)}</p>` : ''}
      ${st.length ? `<div class="kit-grid">${st.map(([k, v]) => `<div><i>${esc(k)}</i><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      <p id="kit-online" class="kit-sub">${who ? '랭킹에 올리는 중…' : '<a href="../account.html">로그인</a>하면 랭킹에 올라가고 골드도 받아요.'}</p>
      <ol id="kit-rank"><li class="kit-skel"></li><li class="kit-skel"></li><li class="kit-skel"></li></ol>
      <div class="kit-row"><button class="kit-btn" id="kit-again">↻ 다시 하기</button><a class="kit-btn sub" href="../ranking.html#${esc(opt.game)}">전체 랭킹</a></div>
    </div>`;
    box.hidden = false;
    document.getElementById('kit-again').onclick = () => { box.hidden = true; begin(); };
    if (score !== null) countUp(document.getElementById('kit-big'), score);
    if (isBest) { setTimeout(() => { confetti(); sfx('win'); }, 250); } else sfx(score === null ? 'tap' : 'lose');
    if (who && score !== null && !opt.noScore) {
      try {
        const r = await Hub.submitScore(opt.game, score);
        const coin = r.reward > 0 ? ` · 💰 +${r.reward} 골드` : r.earned_today >= r.cap ? ' · 오늘 골드는 다 받았어요' : '';
        document.getElementById('kit-online').textContent = `${who.name} 님 서버 최고 ${fmt(r.best)} · 전체 ${r.rank}등${coin}`;
      } catch (e) {
        document.getElementById('kit-online').textContent = '랭킹에 올리지 못했어요. (' + e.message + ')';
      }
    }
    if (opt.noScore) { document.getElementById('kit-rank').remove(); return; }
    try {
      const list = await Hub.leaderboard(opt.game, 10);
      const medal = ['🥇', '🥈', '🥉'];
      document.getElementById('kit-rank').innerHTML = list.length
        ? list.map(r => `<li class="${who && r.name === who.name ? 'me' : ''}"><span>${medal[r.pos - 1] || r.pos + '.'} ${esc(r.name)}</span><span>${fmt(r.score)}</span></li>`).join('')
        : '<li>아직 기록이 없어요. 첫 번째가 되어 보세요!</li>';
    } catch (e) {
      document.getElementById('kit-rank').innerHTML = '<li>순위를 불러오지 못했어요.</li>';
    }
  }
  function countUp(el, to) {
    if (!el) return;
    const t0 = performance.now(), dur = 700, dec = Math.abs(to % 1) > 0 ? 1 : 0;
    const f = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Number((to * e).toFixed(dec)).toLocaleString('ko-KR') + (opt.unit || ''); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }

  /* ---------------- DOM 효과 ---------------- */
  function confetti(n) {
    const c = document.createElement('canvas'); c.className = 'kit-confetti'; document.body.append(c);
    const d = devicePixelRatio || 1, W = innerWidth, H = innerHeight; c.width = W * d; c.height = H * d;
    const x = c.getContext('2d'); x.scale(d, d);
    const cols = ['#ff4fd8', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#fb8500'];
    const ps = Array.from({ length: n || 140 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, s: 5 + Math.random() * 6, c: cols[Math.random() * cols.length | 0] }));
    let t = 0;
    const f = () => {
      x.clearRect(0, 0, W, H); t++;
      for (const p of ps) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
      if (t < 160) requestAnimationFrame(f); else c.remove();
    };
    f();
  }
  // 화면 위 (x,y)에 글자가 떠올랐다 사라짐. el을 주면 그 요소 가운데에서.
  function pop(text, x, y, color, size) {
    if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); y = r.top + r.height / 2; x = r.left + r.width / 2; }
    const s = document.createElement('div'); s.className = 'kit-float'; s.textContent = text;
    s.style.left = x + 'px'; s.style.top = y + 'px'; if (color) s.style.color = color; if (size) s.style.fontSize = size + 'px';
    document.body.append(s); setTimeout(() => s.remove(), 900);
  }
  function shake(el, cls) { el = el || document.getElementById('stage'); el.classList.remove(cls || 'kit-shake'); void el.offsetWidth; el.classList.add(cls || 'kit-shake'); }
  function flash(color) { const f = document.createElement('div'); f.className = 'kit-flash'; if (color) f.style.background = color; document.body.append(f); setTimeout(() => f.remove(), 350); }

  /* ---------------- 캔버스 ---------------- */
  // 캔버스 하나를 #stage에 꽉 채워 만든다. g.W, g.H는 화면 크기(논리 픽셀)
  function canvas(label) {
    const stage = document.getElementById('stage');
    stage.innerHTML = `<canvas aria-label="${esc(label || opt.title)}" style="position:absolute;inset:0;width:100%;height:100%;touch-action:none"></canvas>`;
    const cv = stage.querySelector('canvas'), ctx = cv.getContext('2d'), g = { cv, ctx, W: 0, H: 0 };
    g.fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); g.W = r.width; g.H = r.height; cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0); g.dpr = d; g.onfit && g.onfit(); };
    g.fit();
    if (!canvas.bound) { canvas.bound = true; addEventListener('resize', () => canvas.cur && canvas.cur.fit()); }
    canvas.cur = g;
    g.pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    g.fx = fx(g);
    return g;
  }
  // 파티클·글자·흔들림·번쩍임. 매 프레임: g.fx.pre() → 그리기 → g.fx.post(dt)
  function fx(g) {
    const parts = [], texts = [], rings = [];
    let shakeAmt = 0, flashA = 0, flashC = '#fff';
    const F = {
      burst(x, y, o) {
        o = o || {};
        const n = o.n || 14, cols = [].concat(o.color || '#ffd166');
        for (let i = 0; i < n; i++) {
          const a = o.angle !== undefined ? o.angle + (Math.random() - .5) * (o.spread || Math.PI * 2) : Math.random() * Math.PI * 2;
          const sp = (o.speed || 4) * (.35 + Math.random() * .9);
          parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: (o.decay || .025) * (.7 + Math.random() * .6), size: (o.size || 4) * (.6 + Math.random() * .8), c: cols[i % cols.length], g: o.gravity === undefined ? .12 : o.gravity, shape: o.shape || 'circle', rot: Math.random() * 6, vr: (Math.random() - .5) * .3, glow: o.glow });
        }
      },
      text(x, y, str, o) { o = o || {}; texts.push({ x, y, str, c: o.color || '#fff', size: o.size || 22, life: 1, vy: o.vy || -1.1, decay: o.decay || .02, stroke: o.stroke !== false }); },
      ring(x, y, o) { o = o || {}; rings.push({ x, y, r: o.r || 4, max: o.max || 60, c: o.color || '#fff', life: 1, w: o.width || 4 }); },
      shake(a) { shakeAmt = Math.max(shakeAmt, a || 6); },
      flash(c, a) { flashC = c || '#fff'; flashA = a || .5; },
      clear() { parts.length = texts.length = rings.length = 0; shakeAmt = flashA = 0; },
      pre() { const c = g.ctx; c.save(); if (shakeAmt > .3) c.translate((Math.random() - .5) * shakeAmt * 2, (Math.random() - .5) * shakeAmt * 2); },
      post(dt) {
        dt = dt || 1; const c = g.ctx;
        for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.r += (r.max - r.r) * .18 * dt; r.life -= .05 * dt; if (r.life <= 0) { rings.splice(i, 1); continue; } c.globalAlpha = r.life; c.strokeStyle = r.c; c.lineWidth = r.w * r.life; c.beginPath(); c.arc(r.x, r.y, r.r, 0, 7); c.stroke(); }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i]; p.vy += p.g * dt; p.vx *= Math.pow(.98, dt); p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt; p.rot += p.vr * dt;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          c.globalAlpha = Math.min(1, p.life * 1.5); c.fillStyle = p.c;
          if (p.glow) { c.shadowColor = p.c; c.shadowBlur = 10; }
          const s = p.size * (.5 + p.life * .5);
          if (p.shape === 'square') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-s, -s / 2, s * 2, s); c.restore(); }
          else if (p.shape === 'spark') { c.strokeStyle = p.c; c.lineWidth = s * .6; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); c.stroke(); }
          else { c.beginPath(); c.arc(p.x, p.y, s, 0, 7); c.fill(); }
          c.shadowBlur = 0;
        }
        c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = texts.length - 1; i >= 0; i--) {
          const t = texts[i]; t.y += t.vy * dt; t.life -= t.decay * dt; if (t.life <= 0) { texts.splice(i, 1); continue; }
          const sc = t.life > .85 ? 1 + (t.life - .85) * 3 : 1;
          c.globalAlpha = Math.min(1, t.life * 2); c.font = `${t.size * sc}px Jua, sans-serif`;
          if (t.stroke) { c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(t.str, t.x, t.y); }
          c.fillStyle = t.c; c.fillText(t.str, t.x, t.y);
        }
        c.globalAlpha = 1;
        c.restore();
        if (flashA > .01) { c.fillStyle = flashC; c.globalAlpha = flashA; c.fillRect(0, 0, g.W, g.H); c.globalAlpha = 1; flashA *= Math.pow(.85, dt); }
        shakeAmt *= Math.pow(.86, dt);
      },
      get busy() { return parts.length + texts.length + rings.length; },
    };
    return F;
  }
  // 그리기 도우미
  const draw = {
    rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); },
    vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; },
    rgrad(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; },
    text(c, s, x, y, size, color, o) { o = o || {}; c.font = `${size}px Jua, sans-serif`; c.textAlign = o.align || 'center'; c.textBaseline = o.base || 'middle'; if (o.stroke) { c.lineWidth = o.lw || Math.max(3, size / 7); c.strokeStyle = o.stroke; c.lineJoin = 'round'; c.strokeText(s, x, y); } c.fillStyle = color; c.fillText(s, x, y); },
    shadow(c, blur, color, oy) { c.shadowBlur = blur; c.shadowColor = color || 'rgba(0,0,0,.35)'; c.shadowOffsetY = oy || 0; },
    noShadow(c) { c.shadowBlur = 0; c.shadowOffsetY = 0; c.shadowColor = 'transparent'; },
  };

  // 프레임마다 fn(dt) 호출 (dt=1이 60fps 한 프레임). 새로 부르면 앞의 루프는 멈춘다.
  // 일시정지 중에는 fn(0, t, true)로 불러서 화면만 다시 그릴 수 있게 한다.
  let loopId = 0;
  function loop(fn) {
    const id = ++loopId; let last = performance.now();
    const step = t => { if (id !== loopId) return; const dt = paused ? 0 : Math.min(3, (t - last) / 16.67); last = t; const g = canvas.cur; if (g && g.cv.isConnected) g.fx.pre(); let r; try { r = fn(dt, t, paused); } finally { if (g && g.cv.isConnected) g.fx.post(dt); } if (r !== false) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    return () => { if (id === loopId) loopId++; };
  }
  // setTimeout처럼 쓰되 일시정지 중엔 시간이 멈춤
  function wait(ms, fn) {
    let left = ms, last = performance.now(), dead = false;
    const t = () => { if (dead) return; const now = performance.now(); if (!paused) left -= now - last; last = now; if (left <= 0) fn(); else requestAnimationFrame(t); };
    requestAnimationFrame(t);
    return () => { dead = true; };
  }
  const dark = () => document.documentElement.dataset.theme === 'dark';
  // 키보드: Kit.keys['ArrowLeft'] 등이 눌려 있으면 true
  const keys = {};
  addEventListener('keydown', e => { keys[e.key] = true; if (e.key.startsWith('Arrow') || e.key === ' ') { if (document.activeElement === document.body || document.activeElement.tagName === 'CANVAS') e.preventDefault(); } });
  addEventListener('keyup', e => { keys[e.key] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.random() * a.length | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  window.Kit = {
    setup, stat, over, beep, sfx, tone, noise, vibrate, fmt: v => fmt(v), best, canvas, loop, wait, dark, keys, esc,
    pop, confetti, shake, flash, draw, rand, pick, clamp, lerp, shuffle,
    get paused() { return paused; }, get playing() { return playing; }, pause, restart: () => begin(),
  };
})();
