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
    const b = document.getElementById('kit-mute'); if (b) { b.innerHTML = m ? ICON.off : ICON.on; b.classList.toggle('kit-off', m); b.setAttribute('aria-label', m ? '소리 켜기' : '소리 끄기'); }
  }


  /* ---------------- 배경음악: 게임 종류마다 다른 분위기, 작게 반복 ---------------- */
  let bgmOn = ls.get('kit-bgm') !== '0', bgmT = null, bgmNext = 0, bgmStep = 0, bgmStart = 0;
  const STYLES = {
    action: { bpm: 138, root: 220, minor: 1, prog: [0, 8, 3, 10], kick: 1, hat: 1, lead: 1 },
    gun: { bpm: 112, root: 196, minor: 1, prog: [0, 5, 7, 0], kick: 1, hat: 1, lead: 0 },
    puzzle: { bpm: 92, root: 261.6, minor: 0, prog: [0, 9, 5, 7], kick: 0, hat: 0, lead: 0 },
    word: { bpm: 104, root: 293.7, minor: 0, prog: [0, 5, 9, 7], kick: 0, hat: 1, lead: 0 },
    build: { bpm: 96, root: 246.9, minor: 0, prog: [0, 7, 9, 5], kick: 0, hat: 0, lead: 0 },
  };
  function bgmNote(f, t, dur, type, vol) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function bgmTick() {
    if (!ac || muted || !bgmOn || !playing || paused || !opt) return;
    const info = L && L.info(opt.game), S = STYLES[opt.bgm || (info && info.cat)] || STYLES.puzzle;
    const e8 = 60 / S.bpm / 2, now = ac.currentTime;
    if (bgmNext < now) bgmNext = now + 0.05;
    // 1분이 지나면 조금 더 신나게(리드 멜로디 추가)
    const hot = S.lead || (performance.now() - bgmStart > 60000);
    while (bgmNext < now + 0.25) {
      const i = bgmStep % 8, bar = (bgmStep / 8 | 0) % S.prog.length, r = S.root * Math.pow(2, S.prog[bar] / 12);
      const third = S.minor ? ([0, 3, 7].includes(S.prog[bar]) ? 3 : 4) : ([0, 5, 7].includes(S.prog[bar]) ? 4 : 3);
      const tones = [1, Math.pow(2, third / 12), Math.pow(2, 7 / 12), 2];
      if (i === 0 || i === 4) bgmNote(r / 2, bgmNext, e8 * 1.8, 'sine', 0.09);
      if (i === 6) bgmNote(r / 2 * Math.pow(2, 7 / 12), bgmNext, e8 * .9, 'sine', 0.06);
      bgmNote(r * tones[[0, 1, 2, 1, 3, 1, 2, 1][i]], bgmNext, e8 * .9, 'triangle', 0.022);
      if (S.kick && (i === 0 || i === 4)) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, bgmNext); o.frequency.exponentialRampToValueAtTime(40, bgmNext + 0.12); g.gain.setValueAtTime(0.13, bgmNext); g.gain.exponentialRampToValueAtTime(0.0001, bgmNext + 0.15); o.connect(g).connect(master); o.start(bgmNext); o.stop(bgmNext + 0.16); }
      if (S.hat && i % 2) noise(30, 0.018, 9000, (bgmNext - now) * 1000, 0.5);
      if (hot && (i === 0 || i === 3 || i === 6) && (bgmStep / 8 | 0) % 2) bgmNote(r * 2 * tones[[0, 2, 1][[0, 3, 6].indexOf(i)]], bgmNext, e8 * 1.4, 'square', 0.012);
      bgmNext += e8; bgmStep++;
    }
  }
  function bgmRun() { if (!bgmT) bgmT = setInterval(bgmTick, 90); bgmStep = 0; bgmNext = 0; bgmStart = performance.now(); }
  function setBgm(v) { bgmOn = v; ls.set('kit-bgm', v ? '1' : '0'); const b = document.getElementById('kit-bgm'); if (b) { b.classList.toggle('kit-off', !v); b.setAttribute('aria-label', v ? '음악 끄기' : '음악 켜기'); } }
  /* ---------------- 화면 틀 ---------------- */
  const ICON = {"back": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>', "on": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>', "off": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>', "pause": '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>'};
  let playing = false, paused = false;
  function setup(o) {
    opt = o;
    document.title = o.title + ' · 정우의 게임';
    { const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = '../icons/' + o.game + '.svg'; document.head.appendChild(l); }
    const top = document.createElement('header');
    top.className = 'kit-top';
    top.innerHTML = `<a class="kit-ib" href="../" aria-label="게임 목록으로">${ICON.back}</a>
      <img class="kit-ico" src="../icons/${esc(o.game)}.svg" alt=""><h1>${esc(o.title)}</h1>
      <div class="kit-stat" id="kit-stat"></div>
      ${o.bgm === false ? '' : '<button class="kit-ib" id="kit-bgm" aria-label="음악">🎵</button>'}
      <button class="kit-ib" id="kit-mute" aria-label="소리"></button>
      ${o.pausable === false ? '' : '<button class="kit-ib" id="kit-pause" aria-label="일시정지" hidden>' + ICON.pause + '</button>'}`;
    document.body.prepend(top);
    const over = document.createElement('div');
    over.className = 'kit-over'; over.id = 'kit-over'; over.hidden = true;
    document.body.append(over);
    const bg = document.createElement('div'); bg.className = 'kit-bgfx'; document.body.prepend(bg);
    setMute(muted);
    document.getElementById('kit-mute').onclick = () => { audio(); setMute(!muted); };
    { const bb = document.getElementById('kit-bgm'); if (bb) { setBgm(bgmOn); bb.onclick = () => { audio(); setBgm(!bgmOn); }; } }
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
    if (window.Hub && Hub.inviteToast) Hub.inviteToast('../');
    if (L && L.PERKS.some(p => p.id === 'sword' && p.to === o.game) && window.Hub && Hub.user()) Hub.wallet().then(w => { swordLv = Number(w.sword) || 0; const el = document.getElementById('kit-perk-sword'); if (el) el.outerHTML = perkHtml(L.PERKS.find(p => p.id === 'sword')); }).catch(() => {});
    const inv = new URLSearchParams(location.search).get('vs');
    if (inv && /^\d{4}$/.test(inv) && !o.noScore) { history.replaceState(null, '', location.pathname); setTimeout(() => vsOpen(inv), 300); }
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
    if (label !== '최고' && !label.startsWith('🆚')) { if (!primary) primary = label; if (label === primary) { const n = Number(String(value).replace(/[^\d.-]/g, '')); myLive = isNaN(n) || String(value).trim() === '' ? null : n; } }
    const b = stats[label], v = String(value);
    if (b.textContent !== v) { b.textContent = v; if (label !== '최고') { b.classList.remove('kit-bump'); void b.offsetWidth; b.classList.add('kit-bump'); } }
  }
  function showStart() {
    playing = false; showPauseBtn(false);
    const stage = document.getElementById('stage');
    const b = best(), plays = Number(ls.get(playsKey()) || 0);
    const tips = (opt.tips || []).map(t => `<li>${esc(t)}</li>`).join('');
    const P = opt.noScore ? null : metaParts();
    const tabs = [['how', '📖 방법', `<p class="kit-help">${esc(opt.help)}</p>${tips ? `<ul class="kit-tips">${tips}</ul>` : ''}`]];
    if (P) tabs.unshift(['mis', `🎯 도전 ${P.misDone}/${P.misAll}`, P.mis]), tabs.push(['tier', '📊 기록', P.tier], ['ach', `🏆 업적 ${P.got}/${ACH.length}`, P.ach]);
    if (SHOP[opt.game]) tabs.splice(1, 0, ['shop', '🛒 상점', shopHtml()]);
    if (!opt.noScore && opt.versus !== false) tabs.splice(1, 0, ['vs', '⚔️ 대결', vsHtml()]);
    { const lk = opt.noScore ? '' : linkLobbyHtml(); if (lk) tabs.splice(1, 0, ['link', '🔗 연결', lk]); }
    if ((opt.maps || []).length > 1) { const ml = mapList(); tabs.splice(1, 0, ['map', `🗺️ 맵 ${ml.filter(x => x.open).length}/${ml.length}`, mapHtml()]); }
    const first = P && plays === 0 ? 'how' : tabs[0][0];
    stage.innerHTML = `<div class="kit-start">
      <div class="kit-head"><div class="kit-hero"><img src="../icons/${esc(opt.game)}.svg" alt=""></div>
        <div class="kit-headt"><h2>${esc(opt.title)}</h2>${P ? P.lv : `<p class="kit-sub">점수 없이 자유롭게 즐겨요</p>`}${opt.noScore ? '' : linkTopHtml()}</div></div>
      <div class="kit-tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-t="${k}" class="${k === first ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="kit-panes">${tabs.map(([k, , h]) => `<div class="kit-pane" data-t="${k}" ${k === first ? '' : 'hidden'}>${h}</div>`).join('')}</div>
      <div class="kit-gobar"><button class="kit-btn kit-go" id="kit-go">▶ 시작하기</button><small class="kit-hint">Enter 시작 · P 일시정지</small></div>
    </div>`;
    shopBind();
    stage.querySelector('.kit-tabs').onclick = e => { const t = e.target.closest('button'); if (!t) return; sfx('click'); stage.querySelectorAll('.kit-tabs button').forEach(x => x.classList.toggle('on', x === t)); stage.querySelectorAll('.kit-pane').forEach(x => x.hidden = x.dataset.t !== t.dataset.t); };
    document.getElementById('kit-go').onclick = () => begin();
    vsBind(); mapBind();
  }
  async function begin() {
    audio(); sfx('tap'); runCnt = {};
    const go = document.getElementById('kit-go'); if (go) { go.disabled = true; go.textContent = '준비 중…'; }
    linkUsed = {};
    if (vsLive()) active.clear(); else { vsClose(); await shopConsume(); if (L) linkUsed = L.bondTake(opt.game); }
    if (Object.keys(linkUsed).length) setTimeout(() => { const t = L.BONDS.filter(d => linkUsed[d.id]).map(d => d.icon + ' ' + d.eff(linkUsed[d.id])).join(' · '); pop('🔗 ' + t, innerWidth / 2, innerHeight * .32, '#5eead4', 19); }, opt.countdown ? 2600 : 500);
    if (active.size) setTimeout(() => { const names = SHOP[opt.game].filter(x => active.has(x[0])).map(x => x[1] + ' ' + x[2]).join(' · '); pop('🛒 ' + names, innerWidth / 2, innerHeight * .25, '#facc15', 20); sfx('power'); }, opt.countdown ? 2400 : 300);
    const stage = document.getElementById('stage');
    stage.innerHTML = '';
    ls.set(playsKey(), Number(ls.get(playsKey()) || 0) + 1);
    if (opt.bgm !== false) bgmRun();
    if (opt.countdown) {
      const c = document.createElement('div'); c.className = 'kit-count'; document.body.append(c);
      let n = 3; playing = true; paused = true;
      { const m = mapCur(); document.documentElement.dataset.map = m ? m.id : ""; } opt.onStart();
      const step = () => {
        c.textContent = n || 'GO!'; c.classList.remove('kit-countin'); void c.offsetWidth; c.classList.add('kit-countin');
        sfx(n ? 'count' : 'go');
        if (n-- > 0) setTimeout(step, 650); else setTimeout(() => { c.remove(); paused = false; showPauseBtn(true); }, 450);
      };
      step();
    } else { playing = true; paused = false; showPauseBtn(true); { const m = mapCur(); document.documentElement.dataset.map = m ? m.id : ""; } opt.onStart(); }
  }
  function showPauseBtn(v) { const pb = document.getElementById('kit-pause'); if (pb) pb.hidden = !v || vsLive(); const t = document.querySelector('.kit-top'); if (t) t.classList.toggle('kit-on', !!v); }
  function pause(p) {
    if (!playing || p === paused || (p && vsLive())) return;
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

  /* ---------------- 상점: 허브 골드로 아이템을 사서 다음 판에 씀 ---------------- */
  const SHOP = {"balloon": [["plus", "❤️", "여분 풍선", "목숨 4개로 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "blocks": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "breakout": [["plus", "❤️", "여분 공", "목숨 4개로 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "chosung": [["plus", "⏰", "모래시계", "시간 +10초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "city": [["plus", "🏦", "창업 자금", "시작 돈 1,000", 80], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "cook": [["plus", "⏰", "모래시계", "영업 시간 +10초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "duel": [["plus", "🎩", "행운의 모자", "목숨 3개로 시작", 70], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "fishing": [["plus", "⏰", "모래시계", "시간 +10초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "flags": [["plus", "⏰", "모래시계", "시간 +10초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "gomoku": [["plus", "↩️", "무르기 묶음", "한 판 무르기 3번", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "hunt": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "juggle": [["plus", "❤️", "여분 목숨", "목숨 3개로 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "maze": [["plus", "💡", "손전등", "힌트 +2개", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "memory": [["plus", "💚", "두 번째 기회", "틀려도 봐주는 기회 +1", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "merge": [["plus", "↩️", "되돌리기 묶음", "되돌리기 6번", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "mines": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "mole": [["plus", "⏰", "모래시계", "시간 +5초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "pipes": [["plus", "⏰", "모래시계", "시간 +20초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "racing": [["plus", "🔥", "니트로 탱크", "니트로 가득 채우고 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "reaction": [["plus", "🧤", "실수 면제 장갑", "실수 1번 벌점 없음", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "runner": [["plus", "🛡️", "방패", "방패를 들고 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "shooting": [["plus", "⏰", "모래시계", "시간 +10초", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "smith": [["plus", "🔥", "예비 불씨", "불씨 4개로 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "snake": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "space": [["plus", "❤️", "예비 기체", "목숨 4개로 시작", 60], ["plus2", "⚡", "파워 코어", "무기 2단계로 시작", 70], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "spot": [["plus", "🔍", "돋보기", "힌트 +2개", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "stack": [["plus", "📏", "넓은 받침", "첫 블록 25% 넓게", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "typing": [["plus", "❄️", "얼음 시작", "처음 6초 동안 느리게", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "zombie": [["plus", "🧱", "강화 바리케이드", "방벽 체력 150", 70], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "circle": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "one50": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "pitch": [["plus", "👂", "보청기", "다시 듣기 +2번", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "voice": [["plus", "❤️", "여분 목숨", "목숨 4개로 시작", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "hue": [["plus", "⏰", "모래시계", "라운드마다 +8초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "chain": [["plus", "💡", "단어 사전", "힌트 +3개", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "math": [["plus", "⏰", "모래시계", "시간 +10초", 60], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "pairs": [["plus", "⏰", "모래시계", "1단계 +15초", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "fruit": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "planet": [["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]], "park": [["plus", "💡", "힌트 묶음", "이번 판 힌트 +3", 50], ["xp2", "📚", "경험치 2배", "이번 판 XP 2배", 40]]};
  let active = new Set(), shopState = null;
  const selKey = () => 'shopsel:' + opt.game;
  const getSel = () => { try { return new Set(JSON.parse(ls.get(selKey())) || []); } catch (e) { return new Set(); } };
  const boost = id => active.has(id);
  function shopHtml() {
    const items = SHOP[opt.game]; if (!items) return '';
    return `<div id="kit-shop"><div class="kit-wal" id="kit-wal">${window.Hub && Hub.user() ? '💰 골드 불러오는 중…' : '<a href="../account.html">로그인</a>하면 모든 게임에서 번 골드로 아이템을 살 수 있어요'}</div>
      <div class="kit-items">${items.map(([id, ic, n, d, p]) => `<div class="kit-item" data-id="${id}"><span class="ic">${ic}</span><div><b>${esc(n)}</b><small>${esc(d)}</small><small class="own">보유 <em>-</em>개</small></div><div class="act"><button class="kit-buy" data-id="${id}">💰 ${p}</button><label><input type="checkbox" data-id="${id}"> 이번 판</label></div></div>`).join('')}</div>
      <p class="kit-note">골드는 모든 게임에서 점수를 올리면 받아요 (하루 한도 있음) · 체크한 아이템은 시작할 때 1개씩 써요</p></div>`;
  }
  async function shopLoad() {
    const box = document.getElementById('kit-shop'); if (!box || !(window.Hub && Hub.user())) return;
    try {
      const [w, list] = await Promise.all([Hub.wallet(), Hub.shopList(opt.game)]);
      shopState = { gold: Number(w.gold), qty: Object.fromEntries(list.map(x => [x.item, x.qty])) };
      shopPaint();
    } catch (e) { const wl = document.getElementById('kit-wal'); if (wl) wl.textContent = '상점을 불러오지 못했어요'; }
  }
  function shopPaint() {
    const box = document.getElementById('kit-shop'); if (!box || !shopState) return;
    const sel = getSel();
    document.getElementById('kit-wal').innerHTML = `💰 <b>${shopState.gold.toLocaleString('ko-KR')}</b> 골드`;
    box.querySelectorAll('.kit-item').forEach(el => {
      const id = el.dataset.id, q = shopState.qty[id] || 0, price = SHOP[opt.game].find(x => x[0] === id)[4];
      el.querySelector('.own em').textContent = q;
      el.querySelector('.kit-buy').disabled = shopState.gold < price || q >= 9;
      const cb = el.querySelector('input'); cb.disabled = !q; cb.checked = q > 0 && sel.has(id);
      el.classList.toggle('on', cb.checked);
    });
    const tab = document.querySelector('.kit-tabs [data-t="shop"]'); if (tab) { const n = [...sel].filter(id => shopState.qty[id]).length; tab.textContent = '🛒 상점' + (n ? ` (${n})` : ''); }
  }
  function shopBind() {
    const box = document.getElementById('kit-shop'); if (!box) return;
    box.onclick = async e => {
      const b = e.target.closest('.kit-buy'); if (!b) return;
      b.disabled = true;
      try { const r = await Hub.shopBuy(opt.game, b.dataset.id); shopState.gold = Number(r.gold); shopState.qty[b.dataset.id] = r.qty; sfx('coin'); const s = getSel(); s.add(b.dataset.id); ls.set(selKey(), JSON.stringify([...s])); }
      catch (err) { sfx('error'); }
      shopPaint();
    };
    box.onchange = e => { const cb = e.target.closest('input'); if (!cb) return; const s = getSel(); cb.checked ? s.add(cb.dataset.id) : s.delete(cb.dataset.id); ls.set(selKey(), JSON.stringify([...s])); sfx('click'); shopPaint(); };
    shopLoad();
  }
  // 시작할 때 고른 아이템을 서버에서 1개씩 차감하고 이번 판에 켬
  async function shopConsume() {
    active = new Set();
    const sel = [...getSel()]; if (!sel.length || !(window.Hub && Hub.user()) || !SHOP[opt.game]) return;
    try {
      const used = await Promise.race([Hub.shopUse(opt.game, sel), new Promise((_, rej) => setTimeout(() => rej(new Error('t')), 4000))]);
      active = new Set(used || []);
      if (shopState) used.forEach(id => shopState.qty[id] = Math.max(0, (shopState.qty[id] || 1) - 1));
    } catch (e) {}
  }
  /* ---------------- 성장: 등급·레벨·오늘의 도전·업적 ---------------- */
  // 게임별 등급 점수 [브론즈, 실버, 골드, 마스터] (lowBetter 게임은 작을수록 위)
  const TIERS = (window.LINK && LINK.TIERS) || {};
  const L = window.LINK || null;
  let linkUsed = {}, p_tierUp = null;
  const link = id => linkUsed[id] || 0;
  let swordLv = 0;
  const perk = id => !!L && !vsLive() && (id === 'sword' ? swordLv > 0 : L.perkOn(id));
  const sword = () => vsLive() ? 0 : swordLv;
  const TN = ['브론즈', '실버', '골드', '마스터'], TI = ['🥉', '🥈', '🥇', '💎'];
  const TITLE = ['새싹', '초보', '견습', '숙련', '고수', '달인', '명인', '전설'];
  const needXp = l => 60 + l * 30;
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const metaKey = () => 'meta:' + opt.game;
  function metaGet() {
    let m = null; try { m = JSON.parse(ls.get(metaKey())); } catch (e) {}
    m = Object.assign({ xp: 0, lv: 1, tier: -1, ach: {}, bests: 0, games: 0, full: 0, day: {} }, m || {});
    if (m.day.date !== today()) {
      const T = TIERS[opt.game], a = Math.max(0, Math.min(2, m.tier)), b = Math.min(3, a + 1);
      m.day = { date: today(), plays: 0, done: [], ms: T ? [a, b] : [] };
    }
    return m;
  }
  const metaSave = m => ls.set(metaKey(), JSON.stringify(m));
  const reach = (score, i) => { const T = TIERS[opt.game]; return T && score !== null && (opt.lowBetter ? score <= T[i] : score >= T[i]); };
  const tierOf = s => { let t = -1; for (let i = 0; i < 4; i++) if (reach(s, i)) t = i; return t; };
  // 판마다 세는 값: 게임이 Kit.count('콤보', 1) 또는 Kit.count('콤보', 7, 'max')로 알려 줌
  let runCnt = {};
  function count(k, n, mode) { if (!playing) return; n = n === undefined ? 1 : n; runCnt[k] = mode === 'max' ? Math.max(runCnt[k] || 0, n) : (runCnt[k] || 0) + n; }
  function missions(m) {
    const T = TIERS[opt.game], L = [];
    const pool = opt.missions || [];
    if (pool.length) {
      // 날짜로 전용 도전 2개를 고름 (같은 날엔 같은 도전)
      let h = 0; for (const ch of today() + opt.game) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const idx = [...pool.keys()].sort((a, b) => ((a * 2654435761 + h) >>> 0) % 997 - ((b * 2654435761 + h) >>> 0) % 997).slice(0, 2);
      idx.forEach(i => { const q = pool[i]; L.push({ id: 'c' + i, text: q.text, ok: d => (q.sum ? (d.cnt || {})[q.key] || 0 : (d.max || {})[q.key] || 0) >= q.need, prog: d => [Math.min(q.need, q.sum ? (d.cnt || {})[q.key] || 0 : (d.max || {})[q.key] || 0), q.need] }); });
    } else L.push({ id: 'p3', text: '오늘 3판 끝까지 하기', ok: (d) => d.plays >= 3, prog: d => [Math.min(3, d.plays), 3] });
    if (T) m.day.ms.slice(pool.length ? 1 : 0).forEach(i => L.push({ id: 't' + i, text: `${TI[i]} ${TN[i]} 등급 (${opt.lowBetter ? '' : ''}${fmt(T[i])}${opt.lowBetter ? ' 이하' : ' 이상'})`, ok: (d, s) => reach(s, i) }));
    return L;
  }
  const ACH = [
    { id: 'first', icon: '🎮', name: '첫 판', ok: m => m.games >= 1 },
    { id: 'g10', icon: '🔟', name: '10판 도전', ok: m => m.games >= 10 },
    { id: 'g50', icon: '🎖️', name: '50판 장인', ok: m => m.games >= 50 },
    { id: 't0', icon: '🥉', name: '브론즈', ok: m => m.tier >= 0 },
    { id: 't1', icon: '🥈', name: '실버', ok: m => m.tier >= 1 },
    { id: 't2', icon: '🥇', name: '골드', ok: m => m.tier >= 2 },
    { id: 't3', icon: '💎', name: '마스터', ok: m => m.tier >= 3 },
    { id: 'b5', icon: '📈', name: '기록 5번 깨기', ok: m => m.bests >= 5 },
    { id: 'd1', icon: '📅', name: '오늘의 도전 완료', ok: m => m.full >= 1 },
    { id: 'd7', icon: '🗓️', name: '도전 7일 완료', ok: m => m.full >= 7 },
    { id: 'lv10', icon: '👑', name: '레벨 10', ok: m => m.lv >= 10 },
  ];
  // 판이 끝났을 때 경험치·도전·업적을 계산
  function progress(score, isBest) {
    const m = metaGet(), before = { lv: m.lv, xp: m.xp, tier: m.tier };
    const t = tierOf(score), d = m.day;
    d.cnt = d.cnt || {}; d.max = d.max || {}; for (const k in runCnt) { d.cnt[k] = (d.cnt[k] || 0) + runCnt[k]; d.max[k] = Math.max(d.max[k] || 0, runCnt[k]); }
    m.games++; d.plays++; if (isBest) m.bests++; m.hist = (m.hist || []).concat([[Date.now(), score]]).slice(-20);
    let gain = 10 + Math.max(0, t + 1) * 8 + (isBest ? 15 : 0);
    const dbl = active.has('xp2');
    const newM = [];
    for (const q of missions(m)) if (!d.done.includes(q.id) && q.ok(d, score)) { d.done.push(q.id); newM.push(q.text); gain += 40; }
    if (newM.length && d.done.length === missions(m).length) m.full++;
    if (t > m.tier) { p_tierUp = [m.tier, t]; m.tier = t; }
    const ch = L ? L.chainHit(opt.game) : { n: 0, mult: 1 };
    if (ch.n) gain = Math.round(gain * ch.mult);
    const jr = L && score !== null ? L.journeyCheck(opt.game, score) : null;
    if (jr) gain += jr.cleared.length * 50;
    if (dbl) gain *= 2;
    m.xp += gain; while (m.xp >= needXp(m.lv)) { m.xp -= needXp(m.lv); m.lv++; }
    const newA = ACH.filter(a => !m.ach[a.id] && a.ok(m)); newA.forEach(a => m.ach[a.id] = 1);
    metaSave(m);
    ls.set('meta:xp', Number(ls.get('meta:xp') || 0) + gain);
    const bg = L ? L.bondGain(opt.game, runCnt) : [];
    return { m, before, t, gain, newM, newA, ch, jr, bg };
  }
  const lvTitle = l => TITLE[Math.min(TITLE.length - 1, Math.floor((l - 1) / 3))];
  function metaParts() {
    const m = metaGet(), T = TIERS[opt.game], d = m.day, got = ACH.filter(a => m.ach[a.id]).length;
    const lv = `<div class="kit-lv"><b>Lv.${m.lv}</b> <span>${lvTitle(m.lv)}</span>${m.tier >= 0 ? ` <em>${TI[m.tier]} ${TN[m.tier]}</em>` : '<em></em>'}<div class="kit-xp"><i style="width:${m.xp / needXp(m.lv) * 100}%"></i></div><small>${m.xp}/${needXp(m.lv)}</small></div>`;
    const mis = `<ul class="kit-mis">${missions(m).map(q => `<li class="${d.done.includes(q.id) ? 'ok' : ''}"><span>${d.done.includes(q.id) ? '✅' : '🎯'}</span>${esc(q.text)}${q.prog && !d.done.includes(q.id) ? ` <small>${q.prog(d).join('/')}</small>` : ''}<i>+40 XP</i></li>`).join('')}</ul><p class="kit-note">매일 자정(한국 시간)에 새 도전이 나와요</p>`;
    const tier = T ? `<div class="kit-tierline">${T.map((v, i) => `<span class="${m.tier >= i ? 'on' : ''}">${TI[i]}<b>${TN[i]}</b><small>${fmt(v)}${opt.lowBetter ? '↓' : '↑'}</small></span>`).join('')}</div>` : '';
    const ach = `<div class="kit-achs">${ACH.map(a => `<div class="${m.ach[a.id] ? 'on' : ''}"><span>${m.ach[a.id] ? a.icon : '🔒'}</span>${esc(a.name)}</div>`).join('')}</div>`;
    const H = (m.hist || []).map(h => h[1]), avg = H.length ? Math.round(H.reduce((a, c) => a + c, 0) / H.length) : null;
    const mx = Math.max(1, ...H), mn = opt.lowBetter ? Math.min(...H) : 0;
    const bars = H.slice(-12).map(v => { const k = opt.lowBetter ? (H.length ? mn / Math.max(v, 1) : 0) : v / mx; return `<i style="height:${Math.max(6, k * 100)}%" title="${fmt(v)}"></i>`; }).join('');
    const rec = `<div class="kit-rec"><div><i>내 최고</i><b>${fmt(best())}</b></div><div><i>최근 평균</i><b>${fmt(avg)}</b></div><div><i>끝낸 판</i><b>${m.games}판</b></div></div>${H.length ? `<div class="kit-bars" aria-label="최근 점수">${bars}</div><p class="kit-note">최근 ${Math.min(12, H.length)}판 점수 (오른쪽이 최신)</p>` : '<p class="kit-note">아직 끝낸 판이 없어요</p>'}`;
    return { m, lv, mis, tier: tier + rec, ach, got, misDone: d.done.length, misAll: missions(m).length };
  }
  function metaOverHtml(p) {
    const { m, before, t, gain, newM, newA, ch, jr, bg } = p, up = m.lv > before.lv;
    return `<div class="kit-meta kit-meta-over">
      ${t >= 0 ? `<div class="kit-tierwon ${t > before.tier ? 'new' : ''}">${TI[t]} ${TN[t]} 등급${t > before.tier ? ' 첫 달성!' : ''}</div>` : TIERS[opt.game] ? `<div class="kit-tierwon dim">${TI[0]} 브론즈까지 ${fmt(TIERS[opt.game][0])}</div>` : ''}
      <div class="kit-lv"><b>Lv.${m.lv}</b> <span>${lvTitle(m.lv)}</span> <em>+${gain} XP</em><div class="kit-xp"><i id="kit-xpbar" style="width:${up ? 0 : before.xp / needXp(m.lv) * 100}%" data-to="${m.xp / needXp(m.lv) * 100}"></i></div></div>
      ${(() => { const T = TIERS[opt.game]; if (!T || m.tier >= 3) return ''; const n = m.tier + 1; return `<p class="kit-goal">다음 목표: ${TI[n]} ${TN[n]} <b>${fmt(T[n])}</b>${opt.lowBetter ? ' 이하' : ''}</p>`; })()}
      ${linkOverHtml(ch, jr, bg)}
      ${up ? `<div class="kit-lvup">🎉 레벨 업! Lv.${m.lv} ${lvTitle(m.lv)}</div>` : ''}
      ${up ? (opt.maps || []).map((x, i) => i && before.lv < (x.lv || i * 2 + 1) && m.lv >= (x.lv || i * 2 + 1) ? `<div class="kit-jr new">🗺️ 새 맵 열림: ${x.icon} ${esc(x.name)}</div>` : '').join('') : ''}
      ${newM.length || newA.length ? `<div class="kit-toasts">${newM.map(x => `<span class="kit-toast">🎯 ${esc(x.replace(/ \(.*\)/, ''))} <b>+40</b></span>`).join('')}${newA.map(a => `<span class="kit-toast ach">${a.icon} ${esc(a.name)}</span>`).join('')}</div>` : ''}
    </div>`;
  }


  /* ---------------- 맵: 게임마다 여러 맵, 이 게임 레벨이 오르면 하나씩 열림 ---------------- */
  const mapKey = () => 'map:' + opt.game;
  function mapList() { const lv = metaGet().lv; return (opt.maps || []).map((m, i) => Object.assign({ i, open: i === 0 || !!opt.noScore || lv >= (m.lv || i * 2 + 1) }, m)); }
  function mapCur() {
    const L2 = mapList(); if (!L2.length) return null;
    if (vsLive()) return L2[0];
    const id = ls.get(mapKey()), m = L2.find(x => x.id === id && x.open);
    return m || L2[0];
  }
  function mapHtml() {
    const L2 = mapList(), cur = mapCur();
    return `<p class="kit-note">이 게임 레벨이 오르면 새 맵이 열려요. 고른 맵으로 시작해요.</p><div class="kit-maps">${L2.map(m => `<button class="kit-map ${m.open ? '' : 'lock'} ${cur && cur.id === m.id ? 'on' : ''}" data-m="${esc(m.id)}" style="--mc:${m.color || 'var(--accent)'}"><span class="e">${m.open ? m.icon : '🔒'}</span><b>${esc(m.name)}</b><small>${m.open ? esc(m.desc || '') : `Lv.${m.lv || m.i * 2 + 1}에 열려요`}</small></button>`).join('')}</div>`;
  }
  function mapBind() {
    const box = document.querySelector('.kit-pane[data-t="map"]'); if (!box) return;
    box.onclick = e => {
      const b = e.target.closest('.kit-map'); if (!b) return;
      if (b.classList.contains('lock')) { sfx('error'); return; }
      ls.set(mapKey(), b.dataset.m); sfx('click');
      box.querySelectorAll('.kit-map').forEach(x => x.classList.toggle('on', x === b));
      const go = document.getElementById('kit-go'); const m = mapCur(); if (go && m) go.textContent = `▶ ${m.icon} ${m.name}에서 시작`;
    };
    const go = document.getElementById('kit-go'), m = mapCur(); if (go && m && (opt.maps || []).length > 1) go.textContent = `▶ ${m.icon} ${m.name}에서 시작`;
  }
  /* ---------------- 게임끼리 잇기: 여정 · 연결 보너스 · 다음 게임 ---------------- */
  function linkOverHtml(ch, jr, bg) {
    if (!L) return '';
    let h = '';
    const tw = p_tierUp; p_tierUp = null;
    if (tw) for (const q of L.PERKS.filter(x => x.from === opt.game && x.tier >= 0 && tw[0] < x.tier && tw[1] >= x.tier)) { const to = L.info(q.to); h += `<a class="kit-bond on new" href="../${q.to}/"><span class="e">🔓</span><span><small>연결 해금! ${to.emoji} ${esc(to.name)}</small>${esc(q.name)}: ${esc(q.eff)}</span><b>→</b></a>`; }
    for (const { d, n, have } of bg || []) { const to = L.info(d.to); h += `<a class="kit-bond" href="../${d.to}/"><span class="e">${d.icon}</span><span><small>재료 +${n} (가방 ${have}개)</small>${esc(d.name)} → ${to.emoji} ${esc(to.name)}에서 쓰기</span><b>→</b></a>`; }
    if (jr && jr.cleared.length) h += `<div class="kit-jr new">🗺️ 여정 ${jr.at}단계 돌파! <b>+${jr.cleared.length * 50} XP</b></div>`;
    if (ch && ch.n) h += `<div class="kit-chain">🔗 연결 ${ch.n} · 경험치 <b>+${Math.round((ch.mult - 1) * 100)}%</b>${ch.up ? ' (올랐어요!)' : ''}</div>`;
    const s = L.suggest(opt.game);
    if (s) {
      const nb = Math.min(5, ((ch && ch.n) || 0) + 1) * 10;
      h += `<a class="kit-next" href="../${s.key}/"><span class="e">${s.emoji}</span><span><small>${s.why} · 이어서 하면 경험치 +${nb}%</small>${esc(s.name)}</span><b>→</b></a>`;
    }
    return h;
  }
  function perkHtml(p) {
    const fr = L.info(p.from);
    if (p.id === 'sword') return swordLv > 0 ? `<div class="kit-bond on" id="kit-perk-sword"><span class="e">${p.icon}</span><span><small>🔓 ${fr.emoji} ${esc(fr.name)}에서 강화한 검 +${swordLv}</small>검 +${Math.floor(swordLv / 3)} 강화된 채로 시작</span></div>` : `<a class="kit-bond" id="kit-perk-sword" href="../${p.from}/"><span class="e">${p.icon}</span><span><small>🔗 ${fr.emoji} ${esc(fr.name)}와 연결</small>${esc(p.eff)}</span><b>→</b></a>`;
    const on = L.perkOn(p.id);
    return on ? `<div class="kit-bond on"><span class="e">${p.icon}</span><span><small>🔓 ${fr.emoji} ${esc(fr.name)}에서 해금</small>${esc(p.name)}: ${esc(p.eff)}</span></div>`
      : `<a class="kit-bond" href="../${p.from}/"><span class="e">🔒</span><span><small>${fr.emoji} ${esc(fr.name)}에서 ${L.TI[p.tier]} ${L.TN[p.tier]} 달성하면 해금</small>${esc(p.name)}: ${esc(p.eff)}</span><b>→</b></a>`;
  }
  // 시작 화면 위쪽 한 줄: 지금 적용되는 연결만
  function linkTopHtml() {
    if (!L) return '';
    const j = L.journey(), s = L.stage(j.i), b = L.bag(), c = L.chainNow(), bits = [];
    if (s && s.key === opt.game) bits.push(`🗺️ 여정 ${j.i + 1}단계: ${esc(s.text)}`);
    for (const d of L.BONDS.filter(x => x.to === opt.game)) { const n = Math.min(d.use, b[d.id] || 0); if (n) bits.push(`${d.icon} ${esc(d.eff(n))}`); }
    for (const p of L.PERKS.filter(x => x.to === opt.game && x.tier >= 0 && L.perkOn(x.id))) bits.push(`${p.icon} ${esc(p.name)}`);
    if (c.g && c.g !== opt.game && Date.now() - c.t < L.CHAIN_MS) bits.push(`🔗 연결 +${Math.min(5, c.n + 1) * 10}%`);
    return bits.length ? `<div class="kit-linktop">${bits.map(x => `<span>${x}</span>`).join('')}</div>` : '';
  }
  function linkLobbyHtml() {
    if (!L) return '';
    const j = L.journey(), s = L.stage(j.i), c = L.chainNow();
    let h = '';
    if (s && s.key === opt.game) h += `<div class="kit-jr">🗺️ 여정 ${j.i + 1}단계 · 이 게임에서 <b>${esc(s.text)}</b> 달성하면 다음 게임으로!</div>`;
    else if (s) h += `<a class="kit-jr dim" href="../${s.key}/">🗺️ 여정 ${j.i + 1}단계는 ${s.emoji} ${esc(s.name)} · 가기 →</a>`;
    if (c.n && c.g !== opt.game) h += `<div class="kit-chain">🔗 연결 ${c.n} 이어가는 중 · 여기서 끝내면 경험치 +${Math.min(5, c.n + 1) * 10}%</div>`;
    else if (c.g && c.g !== opt.game && Date.now() - c.t < L.CHAIN_MS) h += `<div class="kit-chain">🔗 다른 게임에서 왔어요 · 끝내면 연결 보너스 +10%</div>`;
    const b = L.bag();
    for (const d of L.BONDS.filter(x => x.to === opt.game)) { const n = Math.min(d.use, b[d.id] || 0), fr = L.info(d.from); h += n ? `<div class="kit-bond on"><span class="e">${d.icon}</span><span><small>🔗 ${fr.emoji} ${esc(fr.name)}에서 가져온 재료 ${n}개</small>이번 판 ${esc(d.eff(n))}</span></div>` : `<a class="kit-bond" href="../${d.from}/"><span class="e">${d.icon}</span><span><small>🔗 연결 재료 없음</small>${fr.emoji} ${esc(fr.name)}에서 ${esc(d.name)}을(를) 모으면 ${esc(d.eff(1))}씩</span><b>→</b></a>`; }
    for (const d of L.BONDS.filter(x => x.from === opt.game)) { const to = L.info(d.to); h += `<div class="kit-bond out"><span class="e">${d.icon}</span><span><small>이 게임에서 '${esc(d.key)}' ${d.per}번마다</small>${esc(d.name)} → ${to.emoji} ${esc(to.name)} (가방 ${b[d.id] || 0}/9)</span></div>`; }
    for (const p of L.PERKS.filter(x => x.to === opt.game)) h += perkHtml(p);
    for (const p of L.PERKS.filter(x => x.from === opt.game && x.tier >= 0)) { const to = L.info(p.to), on = L.perkOn(p.id); h += `<div class="kit-bond out ${on ? 'on' : ''}"><span class="e">${p.icon}</span><span><small>${on ? '🔓 해금함' : `🔒 이 게임에서 ${L.TI[p.tier]} ${L.TN[p.tier]} 달성하면`}</small>${to.emoji} ${esc(to.name)}: ${esc(p.eff)}</span></div>`; }
    return h ? `<div class="kit-linkbar">${h}</div>` : '';
  }
  /* ---------------- 결과 창 ---------------- */
  async function over(score, note, extra) {
    if (!playing && score === undefined) return;
    playing = false; paused = false; showPauseBtn(false);
    const V = vs && vs.state === 'play' ? vs : null;
    if (V) { V.state = 'end'; V.mine = score === undefined ? null : score; clearInterval(V.iv); V.cast('d', { id: V.me.id, s: V.mine }); }
    const box = document.getElementById('kit-over');
    const old = best();
    const isBest = score !== null && (old === null ? (opt.lowBetter || score > 0) : better(score, old));
    if (isBest) { ls.set(bestKey(), score); stat('최고', fmt(score)); }
    const prog = score !== null && !opt.noScore ? progress(score, isBest) : null;
    const who = window.Hub && Hub.user();
    const st = (extra && extra.stats) || [];
    box.innerHTML = `<div class="kit-card kit-pop">
      <div class="kit-medal">${isBest ? '🏆' : score === null ? '🎮' : '⭐'}</div>
      <h2>${isBest ? '새 최고 기록!' : '게임 끝'}</h2>
      ${score === null ? '' : `<div class="kit-big" id="kit-big">0</div>`}
      ${!isBest && old !== null && score !== null ? `<p class="kit-sub">내 최고 ${fmt(old)}</p>` : ''}
      ${note ? `<p>${esc(note)}</p>` : ''}
      ${V ? '<div id="kit-vs" class="kit-vsres"></div>' : ''}
      ${st.length ? `<div class="kit-grid">${st.map(([k, v]) => `<div><i>${esc(k)}</i><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      ${prog ? metaOverHtml(prog) : ''}
      <p id="kit-online" class="kit-sub">${who ? '랭킹에 올리는 중…' : '<a href="../account.html">로그인</a>하면 랭킹에 올라가고 골드도 받아요.'}</p>
      <ol id="kit-rank"><li class="kit-skel"></li><li class="kit-skel"></li><li class="kit-skel"></li></ol>
      <div class="kit-row"><button class="kit-btn" id="kit-again">↻ 다시 하기</button><a class="kit-btn sub" href="../ranking.html#${esc(opt.game)}">🏆 랭킹</a></div><div class="kit-row kit-row2"><button class="kit-link" id="kit-lobby">🎯 도전·업적 보기</button><a class="kit-link" href="../">🏠 게임 목록</a></div>
    </div>`;
    box.hidden = false;
    document.getElementById('kit-again').onclick = () => { box.hidden = true; vsClose(); begin(); };
    document.getElementById('kit-lobby').onclick = () => { box.hidden = true; vsClose(); showStart(); };
    if (V) vsFoe();
    if (score !== null) countUp(document.getElementById('kit-big'), score);
    if (prog) { setTimeout(() => { const xb = document.getElementById('kit-xpbar'); if (xb) xb.style.width = xb.dataset.to + '%'; }, 500); if (prog.m.lv > prog.before.lv || prog.newA.length || prog.newM.length) setTimeout(() => { sfx('levelup'); if (prog.m.lv > prog.before.lv) confetti(80); }, 900); }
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


  // ---- 실시간 대결: Supabase Realtime(broadcast + presence)를 웹소켓으로 직접 쓴다 ----
  const RT = 'wss://nkeeayhodmauifevmaga.supabase.co/realtime/v1/websocket?apikey=sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW&vsn=1.0.0';
  let vs = null, primary = null, myLive = null;
  const vsLive = () => vs && (vs.state === 'play' || vs.state === 'ready');
  function vsMe() {
    let id = sessionStorage.getItem('kit-vsid');
    if (!id) { id = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('kit-vsid', id); }
    const u = window.Hub && Hub.user();
    return { id, name: (u && u.name) || ('손님' + id.slice(0, 3).toUpperCase()) };
  }
  function vsRec(d) {
    const k = 'vs:' + opt.game; let r; try { r = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { r = {}; }
    r = { w: r.w || 0, l: r.l || 0, d: r.d || 0 };
    if (d) { r[d]++; try { localStorage.setItem(k, JSON.stringify(r)); } catch (e) {} }
    return r;
  }
  function vsHtml() {
    const r = vsRec();
    return `<div class="kit-vs">
      <p class="kit-help">같은 게임을 <b>동시에</b> 시작해서 점수로 겨뤄요. 상대 점수는 위쪽에 실시간으로 보여요.</p>
      <button class="kit-btn" id="kit-vsq">⚡ 빠른 대결</button>
      <div class="kit-vsfriend"><button class="kit-btn sub" id="kit-vsmk">🏠 방 만들기</button><input id="kit-vscode" maxlength="4" inputmode="numeric" placeholder="방 코드"><button class="kit-btn sub" id="kit-vsjoin">입장</button></div>
      ${window.Hub && Hub.user() ? '<div class="kit-vsfr" id="kit-vsfr"><button class="kit-btn sub" id="kit-vsfrb">👥 친구에게 대결 신청</button></div>' : ''}
      <p class="kit-sub">내 전적 <b>${r.w}승 ${r.l}패${r.d ? ' ' + r.d + '무' : ''}</b> · 대결 중엔 아이템·일시정지를 쓰지 않아요</p>
    </div>`;
  }
  function vsBind() {
    const q = document.getElementById('kit-vsq'); if (!q) return;
    q.onclick = () => { audio(); sfx('tap'); vsOpen('open'); };
    document.getElementById('kit-vsmk').onclick = () => { audio(); sfx('tap'); vsOpen(String(1000 + Math.random() * 9000 | 0)); };
    const fb = document.getElementById('kit-vsfrb');
    if (fb) fb.onclick = async () => {
      sfx('tap'); const box = document.getElementById('kit-vsfr'); box.innerHTML = '<p class="kit-sub">친구 목록을 불러오는 중…</p>';
      let rows = [];
      try { rows = (await Hub.friends()).filter(r => r.state === 'friend'); } catch (e) { box.innerHTML = `<p class="kit-sub">${esc(e.message)}</p>`; return; }
      box.innerHTML = rows.length ? rows.map(r => `<button class="kit-btn sub kit-frb" data-id="${esc(r.id)}">⚔️ ${esc(r.name)}</button>`).join('') : '<p class="kit-sub">아직 친구가 없어요. <a href="../friends.html">친구 추가하기</a></p>';
      box.querySelectorAll('.kit-frb').forEach(b => b.onclick = async () => {
        const code = String(1000 + Math.random() * 9000 | 0); b.disabled = true;
        try { await Hub.invite(b.dataset.id, opt.game, opt.title, code); vsOpen(code); } catch (e) { pop(e.message, innerWidth / 2, innerHeight * .4, '#f87171'); b.disabled = false; }
      });
    };
    const inp = document.getElementById('kit-vscode');
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') document.getElementById('kit-vsjoin').click(); };
    document.getElementById('kit-vsjoin').onclick = () => { const c = inp.value.trim(); if (!/^\d{4}$/.test(c)) { inp.focus(); pop('숫자 4자리를 넣어 주세요', innerWidth / 2, innerHeight * .4, '#f87171'); return; } audio(); sfx('tap'); vsOpen(c); };
  }
  function vsBox(html) {
    let b = document.getElementById('kit-vsbox');
    if (!html) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'kit-vsbox'; b.className = 'kit-over'; document.body.append(b); }
    b.innerHTML = `<div class="kit-card kit-pop">${html}</div>`;
  }
  function vsClose() {
    const v = vs; vs = null; if (!v) return;
    clearInterval(v.hb); clearInterval(v.iv); clearTimeout(v.to);
    try { v.ws.close(); } catch (e) {}
    const k = Object.keys(stats).find(x => x.startsWith('🆚'));
    if (k) { stats[k].parentNode.remove(); delete stats[k]; }
  }
  function vsOpen(code) {
    vsClose();
    const me = vsMe(), topic = 'realtime:kitvs-' + opt.game + '-' + code;
    let ws; try { ws = new WebSocket(RT); } catch (e) { ws = null; }
    const v = vs = { ws, topic, me, code, foe: null, state: 'wait', t0: Date.now(), people: {}, joined: false, ref: 0 };
    v.send = (event, payload, t) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: String(++v.ref) })); };
    v.cast = (event, payload) => v.send('broadcast', { type: 'broadcast', event, payload });
    v.track = busy => v.send('presence', { type: 'presence', event: 'track', payload: { name: me.name, t: v.t0, busy: busy ? 1 : 0 } });
    v.to = setTimeout(() => { if (vs === v && !v.joined) { v.closed = true; vsPaint(); } }, 9000);
    if (!ws) { v.closed = true; vsPaint(); return; }
    ws.onopen = () => {
      v.send('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: me.id }, private: false } });
      v.hb = setInterval(() => v.send('heartbeat', {}, 'phoenix'), 25000);
    };
    ws.onmessage = e => {
      if (vs !== v) return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.topic !== topic) return;
      const pl = m.payload || {};
      if (m.event === 'phx_reply' && !v.joined && pl.status === 'ok') { v.joined = true; v.track(false); vsPaint(); }
      else if (m.event === 'phx_reply' && !v.joined && pl.status === 'error') { v.closed = true; vsPaint(); }
      else if (m.event === 'presence_state') vsPres(pl, {});
      else if (m.event === 'presence_diff') vsPres(pl.joins || {}, pl.leaves || {});
      else if (m.event === 'broadcast') vsMsg(pl.event, pl.payload || {});
    };
    ws.onclose = () => { if (vs !== v) return; clearInterval(v.hb); v.closed = true; if (v.state === 'wait') vsPaint(); else if (v.foe && !v.foe.done) { v.foe.lost = true; vsFoe(); } };
    vsPaint();
  }
  function vsPres(joins, leaves) {
    const v = vs; if (!v) return;
    for (const k in leaves) delete v.people[k];
    for (const k in joins) { const mt = (joins[k].metas || [])[0] || {}; v.people[k] = { name: String(mt.name || '?').slice(0, 12), t: mt.t || 0, busy: mt.busy }; }
    if (v.state === 'wait') {
      const free = Object.entries(v.people).filter(([, p]) => !p.busy).sort((a, b) => a[1].t - b[1].t || (a[0] < b[0] ? -1 : 1));
      if (v.people[v.me.id] && free.length >= 2 && free[0][0] === v.me.id) { const [gk, gp] = free[1]; const seed = 1 + Math.random() * 2e9 | 0; v.cast('m', { a: v.me.id, b: gk, an: v.me.name, seed }); vsGo({ id: gk, name: gp.name }, seed); return; }
      vsPaint();
    } else if (v.foe && !v.foe.done && !v.people[v.foe.id]) { v.foe.left = true; vsFoe(); }
  }
  function vsMsg(ev, p) {
    const v = vs; if (!v) return;
    if (ev === 'm' && p.b === v.me.id && v.state === 'wait') vsGo({ id: p.a, name: String(p.an || '?').slice(0, 12) }, p.seed);
    else if (ev === 'g' && v.foe && p.id === v.foe.id) { if (opt.onVs) try { opt.onVs(p.d || {}); } catch (e) {} }
    else if (v.foe && p.id === v.foe.id && (ev === 's' || ev === 'd')) {
      const s = p.s === null || p.s === undefined || isNaN(p.s) ? null : Number(p.s);
      if (ev === 's' && !v.foe.done) v.foe.s = s;
      if (ev === 'd') { v.foe.s = s; v.foe.done = true; }
      vsFoe();
    }
  }
  function vsPaint() {
    const v = vs; if (!v || v.state !== 'wait') return;
    if (v.closed) {
      vsBox(`<div class="kit-medal">📡</div><h2>연결하지 못했어요</h2><p>인터넷 연결을 확인하고 다시 해 주세요.</p><div class="kit-row"><button class="kit-btn" id="kit-vsx">닫기</button></div>`);
    } else {
      const n = Object.keys(v.people).length;
      vsBox(`<div class="kit-medal kit-spin">⚔️</div><h2>${v.joined ? '상대를 기다리는 중…' : '연결하는 중…'}</h2>
        ${v.code === 'open' ? '<p>같은 게임에서 <b>빠른 대결</b>을 누른 사람과 바로 이어져요.</p>' : `<p>방 코드</p><div class="kit-code">${v.code}</div><p>친구에게 이 번호를 알려 주세요.</p>`}
        <p class="kit-sub">${v.joined ? `이 방에 ${n}명` : ''}</p>
        <div class="kit-row"><button class="kit-btn sub" id="kit-vsx">취소</button></div>`);
    }
    document.getElementById('kit-vsx').onclick = () => { sfx('click'); vsClose(); vsBox(); };
  }
  function vsGo(foe, seed) {
    const v = vs; v.seed = Number(seed) || 1; v.foe = Object.assign(foe, { s: null, done: false }); v.state = 'ready'; v.track(true);
    vsBox(`<div class="kit-medal">🆚</div><h2>${esc(foe.name)} 님과 대결!</h2><p>곧 시작해요. 점수가 더 ${opt.lowBetter ? '낮은' : '높은'} 사람이 이겨요.</p>`); sfx('power');
    setTimeout(() => {
      if (vs !== v) return;
      vsBox(); document.getElementById('kit-over').hidden = true; v.state = 'play'; myLive = null;
      begin().then(() => { stat('🆚 ' + foe.name.slice(0, 5), '-'); v.iv = setInterval(() => { if (vs === v && v.state === 'play') v.cast('s', { id: v.me.id, s: myLive }); }, 600); });
    }, 1800);
  }
  function vsFoe() {
    const v = vs; if (!v || !v.foe) return;
    const f = v.foe, k = Object.keys(stats).find(x => x.startsWith('🆚'));
    if (k) stat(k, (f.s === null ? '-' : fmt(f.s)) + (f.done ? '✔' : f.left || f.lost ? '✖' : ''));
    const el = document.getElementById('kit-vs'); if (!el || v.state !== 'end') return;
    const a = v.mine, gone = (f.left || f.lost) && !f.done;
    let win = null;
    if (gone) win = 1;
    else if (f.done) win = a === null ? (f.s === null ? 0 : -1) : f.s === null ? 1 : a === f.s ? 0 : better(a, f.s) ? 1 : -1;
    const head = win === null ? '⏳ 상대가 아직 하는 중…' : gone ? '🏳️ 상대가 나갔어요 · 승리!' : win > 0 ? '🎉 승리!' : win < 0 ? '😢 패배' : '🤝 무승부';
    el.className = 'kit-vsres' + (win > 0 ? ' win' : win < 0 ? ' lose' : '');
    el.innerHTML = `<b class="kit-vshead">${head}</b>
      <div class="kit-vsrow"><span><i>나</i>${fmt(a)}</span><em>VS</em><span><i>${esc(f.name)}</i>${fmt(f.s)}${f.done ? '' : ' …'}</span></div>
      ${win === null ? '' : `<button class="kit-btn" id="kit-vsre">⚔️ 다시 대결</button>`}`;
    const re = document.getElementById('kit-vsre');
    if (re) re.onclick = () => { sfx('tap'); const c = v.code; document.getElementById('kit-over').hidden = true; vsOpen(c); };
    if (win !== null && !v.rec) {
      v.rec = 1; vsRec(win > 0 ? 'w' : win < 0 ? 'l' : 'd');
      if (win > 0) { setTimeout(() => { confetti(90); sfx('win'); }, 200); } else if (win < 0) sfx('lose');
      clearInterval(v.hb); setTimeout(() => { if (vs === v) { try { v.ws.close(); } catch (e) {} } }, 1500);
    }
  }

  window.Kit = {
    count, boost, link, perk, sword, map: () => mapCur() || {},
    // 대결 중이면 { seed, foe, me } (두 사람이 같은 seed로 같은 판을 만들 수 있어요), 아니면 null
    vs: () => vsLive() && vs.foe ? { seed: vs.seed, foe: vs.foe.name, me: vs.me.name } : null,
    vsSend: d => { if (vsLive() && vs.foe) vs.cast('g', { id: vs.me.id, d }); },
    setup, stat, over, beep, sfx, tone, noise, vibrate, fmt: v => fmt(v), best, canvas, loop, wait, dark, keys, esc,
    pop, confetti, shake, flash, draw, rand, pick, clamp, lerp, shuffle,
    get paused() { return paused; }, get playing() { return playing; }, pause, restart: () => begin(),
  };
})();
