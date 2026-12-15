// 게임 모음 공용 도구: 위쪽 막대, 시작 화면, 결과 창, 최고 기록, 온라인 랭킹.
// 쓰는 법: <script src="../hub.js"></script><script src="../kit.js"></script> 다음에
//   Kit.setup({ game:'mole', title:'두더지 팡팡', emoji:'🐹', help:'설명', unit:'점', lowBetter:false, onStart(){...} })
//   게임이 끝나면 Kit.over(점수)
(function () {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';

  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Jua&display=swap';
  document.head.append(font);

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let opt = null;
  const bestKey = () => 'best:' + opt.game;
  function best() { try { const v = localStorage.getItem(bestKey()); return v === null ? null : Number(v); } catch (e) { return null; } }
  const better = (a, b) => b === null || (opt.lowBetter ? a < b : a > b);
  const fmt = v => v === null || v === undefined ? '-' : Number(v).toLocaleString('ko-KR') + (opt.unit || '');

  function setup(o) {
    opt = o;
    document.title = o.title + ' · 정우의 게임';
    const top = document.createElement('header');
    top.className = 'kit-top';
    top.innerHTML = `<a href="../" aria-label="게임 목록으로">←</a><h1>${esc(o.emoji)} ${esc(o.title)}</h1><div class="kit-stat" id="kit-stat"></div>`;
    document.body.prepend(top);
    const over = document.createElement('div');
    over.className = 'kit-over';
    over.id = 'kit-over';
    over.hidden = true;
    document.body.append(over);
    if (!o.noScore) stat('최고', fmt(best()));
    showStart();
  }
  const stats = {};
  function stat(label, value) {
    const box = document.getElementById('kit-stat');
    if (!stats[label]) {
      const s = document.createElement('span');
      s.innerHTML = `${esc(label)} <b></b>`;
      box.append(s);
      stats[label] = s.querySelector('b');
    }
    stats[label].textContent = value;
  }
  function showStart() {
    const stage = document.getElementById('stage');
    stage.innerHTML = `<div class="kit-start"><div class="kit-emoji">${esc(opt.emoji)}</div><p>${esc(opt.help)}</p><button class="kit-btn" id="kit-go">시작하기</button></div>`;
    document.getElementById('kit-go').onclick = () => { stage.innerHTML = ''; opt.onStart(); };
  }

  async function over(score, note) {
    const box = document.getElementById('kit-over');
    const old = best();
    const isBest = score !== null && (old === null ? (opt.lowBetter || score > 0) : better(score, old));
    const first = score !== null && old === null;
    if (isBest || first) { try { localStorage.setItem(bestKey(), score); } catch (e) {} stat('최고', fmt(score)); }
    const who = window.Hub && Hub.user();
    box.innerHTML = `<div class="kit-card">
      <h2>${isBest ? '🎉 최고 기록!' : '게임 끝'}</h2>
      <div class="kit-big">${fmt(score)}</div>
      ${note ? `<p>${esc(note)}</p>` : ''}
      <p id="kit-online">${who ? '랭킹에 올리는 중…' : '<a href="../account.html">로그인</a>하면 랭킹에 올라가요.'}</p>
      <ol id="kit-rank"><li>순위 불러오는 중…</li></ol>
      <div class="kit-row"><button class="kit-btn" id="kit-again">다시 하기</button><a class="kit-btn sub" href="../ranking.html#${esc(opt.game)}" style="display:flex;align-items:center;text-decoration:none">전체 랭킹</a></div>
    </div>`;
    box.hidden = false;
    document.getElementById('kit-again').onclick = () => { box.hidden = true; opt.onStart(); };
    if (who && score !== null) {
      try {
        const r = await Hub.submitScore(opt.game, score);
        document.getElementById('kit-online').textContent = `${who.name} 님 최고 ${fmt(r.best)} · 전체 ${r.rank}등`;
      } catch (e) {
        document.getElementById('kit-online').textContent = '랭킹에 올리지 못했어요. (' + e.message + ')';
      }
    }
    try {
      const list = await Hub.leaderboard(opt.game, 10);
      document.getElementById('kit-rank').innerHTML = list.length
        ? list.map(r => `<li class="${who && r.name === who.name ? 'me' : ''}"><span>${r.pos}. ${esc(r.name)}</span><span>${fmt(r.score)}</span></li>`).join('')
        : '<li>아직 기록이 없어요. 첫 번째가 되어 보세요!</li>';
    } catch (e) {
      document.getElementById('kit-rank').innerHTML = '<li>순위를 불러오지 못했어요.</li>';
    }
  }

  // 짧은 효과음
  let ac = null;
  function beep(freq, ms, type) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.15, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + (ms || 120) / 1000);
      o.connect(g).connect(ac.destination);
      o.start(); o.stop(ac.currentTime + (ms || 120) / 1000);
    } catch (e) {}
  }

  window.Kit = { setup, stat, over, beep, fmt: v => fmt(v), best };
})();
