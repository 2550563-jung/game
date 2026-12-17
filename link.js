// 게임끼리 잇기: 게임 정보 · 등급 기준 · 여정(모든 게임을 한 줄로 잇는 길) · 연결 보너스
// 허브(index.html)와 모든 게임(kit.js)이 같이 쓴다.
(function () {
  const GAMES = [["mole", "두더지 팡팡", "🐹", "action"], ["reaction", "반응속도 측정기", "⚡", "puzzle"], ["stack", "탑 쌓기", "🏗️", "action"], ["memory", "순서 기억하기", "🧠", "puzzle"], ["circle", "완벽한 원 그리기", "⭕", "puzzle"], ["pitch", "절대음감 테스트", "🎹", "puzzle"], ["voice", "목소리 음정 맞추기", "🎤", "puzzle"], ["hue", "색깔 맞추기", "🎨", "puzzle"], ["chain", "끝말잇기 대결", "🔤", "word"], ["one50", "1부터 50까지", "🔢", "puzzle"], ["math", "번개 암산", "🧮", "word"], ["pairs", "짝꿍 카드 맞추기", "🃏", "puzzle"], ["fruit", "과일 합치기", "🍉", "puzzle"], ["planet", "행성 합치기", "🪐", "puzzle"], ["park", "주차장 탈출", "🅿️", "puzzle"], ["balloon", "풍선 터뜨리기", "🎈", "action"], ["shooting", "사격장", "🎯", "gun"], ["duel", "서부 결투", "🤠", "gun"], ["zombie", "좀비 방어선", "🧟", "gun"], ["forge", "검 강화소", "🗡️", "gun"], ["smith", "대장장이 타이밍", "🔨", "gun"], ["hunt", "강화 몬스터 사냥", "🐉", "gun"], ["build", "자유 건축", "🏠", "build"], ["city", "도시 건설", "🏙️", "build"], ["runner", "점프 러너", "🐕", "action"], ["breakout", "벽돌 깨기", "🧱", "action"], ["snake", "꼬리 늘리기 뱀", "🐍", "action"], ["space", "우주선 슈팅", "🚀", "action"], ["juggle", "공 튀기기", "⚽", "action"], ["racing", "레이싱 피하기", "🏎️", "action"], ["merge", "숫자 합치기", "🔢", "puzzle"], ["mines", "지뢰 찾기", "💣", "puzzle"], ["pipes", "파이프 연결", "🚰", "puzzle"], ["maze", "미로 탈출", "🐭", "puzzle"], ["spot", "숨은 그림 찾기", "🔍", "puzzle"], ["gomoku", "오목", "⚫", "puzzle"], ["chosung", "초성 퀴즈", "🔤", "word"], ["typing", "타자 방어전", "⌨️", "word"], ["flags", "국기 퀴즈", "🏳️", "word"], ["fishing", "낚시왕", "🎣", "word"], ["cook", "요리 주문 맞추기", "🍔", "word"], ["blocks", "블록 채우기", "🟦", "puzzle"]];
  // 등급 점수 [브론즈, 실버, 골드, 마스터] (낮을수록 좋은 게임은 작을수록 위)
  const TIERS = {
    balloon: [40, 120, 300, 600], blocks: [300, 1000, 2500, 6000], breakout: [500, 2000, 6000, 15000], chosung: [5, 12, 20, 30],
    city: [30, 100, 250, 450], cook: [1500, 4000, 8000, 14000], duel: [3, 7, 12, 20], fishing: [100, 300, 700, 1500],
    flags: [8, 15, 25, 40], gomoku: [1, 3, 5, 8], hunt: [3, 8, 15, 25], juggle: [20, 60, 150, 300], maze: [3, 6, 10, 15],
    memory: [5, 9, 13, 18], merge: [1000, 3000, 8000, 20000], mines: [180, 100, 60, 35], mole: [30, 60, 100, 150],
    pipes: [2, 4, 7, 10], racing: [500, 1500, 3500, 7000], reaction: [420, 340, 280, 230], runner: [300, 800, 1800, 4000],
    shooting: [200, 500, 1000, 1800], smith: [8, 15, 25, 35], snake: [30, 80, 180, 350], space: [1000, 4000, 12000, 30000],
    circle: [350, 400, 440, 470], pitch: [40, 80, 130, 180], voice: [150, 400, 800, 1500], hue: [380, 450, 500, 540], chain: [100, 300, 700, 1500],
    fruit: [800, 2000, 4000, 7000], planet: [800, 2000, 4000, 7000], park: [15, 40, 75, 110],
    one50: [6000, 4500, 3500, 2800], math: [150, 350, 600, 900], pairs: [200, 600, 1200, 2000],
    spot: [5, 12, 20, 30], stack: [10, 25, 45, 70], typing: [300, 1000, 2500, 5000], zombie: [500, 2000, 6000, 15000],
};
  const LOW = { reaction: 1, mines: 1, one50: 1 };
  const info = k => { const g = GAMES.find(x => x[0] === k); return g ? { key: g[0], name: g[1], emoji: g[2], cat: g[3] } : null; };
  // 여정 순서: 분류를 번갈아 섞어서 한 바퀴(브론즈) → 두 바퀴(실버) → 골드 → 마스터
  const cats = {}; GAMES.filter(g => TIERS[g[0]]).forEach(g => (cats[g[3]] = cats[g[3]] || []).push(g[0]));
  const ORDER = []; const lists = Object.values(cats);
  for (let i = 0; ORDER.length < lists.reduce((a, l) => a + l.length, 0); i++) lists.forEach(l => { if (l[i]) ORDER.push(l[i]); });
  const TN = ['브론즈', '실버', '골드', '마스터'], TI = ['🥉', '🥈', '🥇', '💎'];
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const fmtS = (k, v) => k === 'one50' ? (v / 100).toFixed(1) + '초' : Number(v).toLocaleString('ko-KR');
  function stage(i) {
    if (i >= ORDER.length * 4) return null;
    const key = ORDER[i % ORDER.length], t = Math.floor(i / ORDER.length), g = info(key), need = TIERS[key][t];
    return { i, key, t, name: g.name, emoji: g.emoji, need, low: !!LOW[key], text: `${TI[t]} ${TN[t]} 등급 (${fmtS(key, need)}${LOW[key] ? ' 이하' : ' 이상'})` };
  }
  const journey = () => get('meta:journey', { i: 0 });
  // 점수를 내면 여정 확인: 지금 단계 게임이고 목표를 넘으면 다음 단계로 (연속으로 여러 단계도 가능)
  function journeyCheck(key, score) {
    const j = journey(), cleared = [];
    let s = stage(j.i);
    while (s && s.key === key && score !== null && (s.low ? score <= s.need : score >= s.need)) { cleared.push(s); j.i++; s = stage(j.i); }
    if (cleared.length) put('meta:journey', j);
    return { cleared, next: stage(j.i), total: ORDER.length * 4, at: j.i };
  }
  // 연결 보너스: 20분 안에 다른 게임으로 이어서 하면 연결 +1 (최대 5) → 경험치 +10%씩
  const CHAIN_MS = 20 * 60e3;
  function chainNow() { const c = get('meta:chain', { n: 0, t: 0, g: '' }); if (Date.now() - c.t > CHAIN_MS) c.n = 0; return c; }
  function chainHit(key) {
    const c = chainNow(), was = c.n;
    if (c.g && c.g !== key && Date.now() - c.t <= CHAIN_MS) c.n = Math.min(5, c.n + 1);
    c.g = key; c.t = Date.now(); c.seen = (c.seen || []).filter(x => x !== key).concat([key]).slice(-6);
    put('meta:chain', c);
    return { n: c.n, up: c.n > was, mult: 1 + c.n * .1 };
  }
  // 다음에 할 게임 추천: 여정 다음 단계가 다른 게임이면 그것, 아니면 최근에 안 한 다른 분류 게임
  function suggest(key) {
    const s = stage(journey().i);
    if (s && s.key !== key) return Object.assign(info(s.key), { why: '🗺️ 여정 다음 단계' });
    const c = chainNow(), me = info(key), pool = ORDER.filter(k => k !== key && !(c.seen || []).includes(k));
    const other = pool.filter(k => info(k).cat !== (me && me.cat));
    const pick = (other.length ? other : pool)[Math.random() * (other.length ? other : pool).length | 0];
    return pick ? Object.assign(info(pick), { why: '🔀 다른 종류도 해 봐요' }) : null;
  }

  // 몇몇 게임끼리 재료로 이어짐: from 게임에서 key를 per개 모을 때마다 재료 1개 → to 게임 시작할 때 최대 use개 자동 사용
  const BONDS = [
    { id: 'fish', icon: '🐟', name: '싱싱한 생선', from: 'fishing', key: '물고기', per: 2, to: 'cook', use: 5, eff: n => `요리 시간 +${n * 2}초` },
    { id: 'lunch', icon: '🍙', name: '든든한 도시락', from: 'cook', key: '손님', per: 4, to: 'fishing', use: 5, eff: n => `낚시 시간 +${n * 2}초` },
    { id: 'steel', icon: '⚙️', name: '강철 조각', from: 'smith', key: '완벽', per: 2, to: 'hunt', use: 5, eff: n => `시작 골드 +${n * 20}` },
    { id: 'ammo', icon: '🎯', name: '사격 훈련표', from: 'shooting', key: '명중', per: 8, to: 'zombie', use: 5, eff: n => `치명타 확률 +${n * 4}%` },
    { id: 'words', icon: '📖', name: '단어 카드', from: 'chain', key: '이은 단어', per: 3, to: 'chosung', use: 5, eff: n => `시간 +${n * 2}초` },
    { id: 'memo', icon: '🔤', name: '초성 메모', from: 'chosung', key: '정답', per: 4, to: 'chain', use: 3, eff: n => `힌트 +${n}개` },
    { id: 'pipe', icon: '🔧', name: '수도관', from: 'pipes', key: '완성', per: 1, to: 'city', use: 5, eff: n => `시작 돈 +${n * 100}` },
  ];
  const CAP = 9;
  const bag = () => get('meta:bag', {});
  // 판이 끝나면: 이 게임이 만드는 재료를 가방에 넣음
  function bondGain(key, cnt) {
    const b = bag(), got = [];
    for (const d of BONDS.filter(x => x.from === key)) {
      const n = Math.min(CAP - (b[d.id] || 0), Math.floor((cnt[d.key] || 0) / d.per));
      if (n > 0) { b[d.id] = (b[d.id] || 0) + n; got.push({ d, n, have: b[d.id] }); }
    }
    if (got.length) put('meta:bag', b);
    return got;
  }
  // 판을 시작하면: 이 게임에서 쓰는 재료를 꺼냄
  function bondTake(key) {
    const b = bag(), used = {};
    for (const d of BONDS.filter(x => x.to === key)) { const n = Math.min(d.use, b[d.id] || 0); if (n) { used[d.id] = n; b[d.id] -= n; } }
    put('meta:bag', b);
    return used;
  }

  // 연결 해금: from 게임에서 tier 등급(0 브론즈, 1 실버…)을 따면 to 게임에 능력이 영구로 열림
  const PERKS = [
    { id: 'eye', icon: '👀', name: '명사수의 눈', from: 'shooting', tier: 1, to: 'duel', eff: '처음부터 가짜 신호가 회색으로 보여요' },
    { id: 'legs', icon: '🏃', name: '달리기 근육', from: 'runner', tier: 1, to: 'racing', eff: '니트로 40% 채우고 출발' },
    { id: 'peek', icon: '🧠', name: '사진 기억', from: 'memory', tier: 1, to: 'pairs', eff: '카드 미리 보기 +1초' },
    { id: 'keys', icon: '⌨️', name: '빠른 손가락', from: 'typing', tier: 1, to: 'chain', eff: '턴마다 시간 +2초' },
    { id: 'turret', icon: '🤖', name: '우주 포탑', from: 'space', tier: 1, to: 'zombie', eff: '자동 포탑 1개로 시작' },
    { id: 'map', icon: '🗺️', name: '지뢰 탐지 지도', from: 'mines', tier: 1, to: 'maze', eff: '미로 힌트 +1개' },
    { id: 'sword', icon: '🗡️', name: '강화한 내 검', from: 'forge', tier: -1, to: 'hunt', eff: '검 강화소의 내 검 단계 ÷ 3 만큼 검 강화된 채 시작 (로그인)' },
  ];
  const tierOfGame = k => (get('meta:' + k, {}).tier ?? -1);
  const perkOn = id => { const p = PERKS.find(x => x.id === id); return !!p && p.tier >= 0 && tierOfGame(p.from) >= p.tier; };
  window.LINK = { GAMES, TIERS, ORDER, TN, TI, info, stage, journey, journeyCheck, chainNow, chainHit, suggest, fmtS, CHAIN_MS, BONDS, bag, bondGain, bondTake, PERKS, perkOn, tierOfGame };
})();
