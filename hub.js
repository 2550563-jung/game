// 정우의 게임 통합 계정. 각 게임이 이 파일 하나로 가입·로그인한다.
// 저장 형식은 supabase-js와 같아서(키 'hub-auth') 계정 화면·스도쿠와 로그인이 이어진다.
(function () {
  const URL_ = 'https://nkeeayhodmauifevmaga.supabase.co';
  const KEY = 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW';
  const STORE = 'hub-auth';
  const NAME = /^[가-힣A-Za-z0-9_]{2,12}$/;
  const MSG = {
    name: '아이디는 한글, 영어, 숫자, 밑줄로 2~12자예요.',
    password: '비밀번호는 6자 이상이에요.',
    taken: '이미 쓰는 아이디예요.',
    wrong: '아이디나 비밀번호가 맞지 않아요.',
    limit: '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.',
    network: '서버에 연결하지 못했어요.',
    server: '처리하지 못했어요. 잠시 뒤 다시 해 주세요.',
    gold: '골드가 모자라요.',
    fast: '너무 빨리 올렸어요. 잠시 뒤 다시 해 주세요.',
    max: '이미 최고 단계예요.',
  };
  const fail = code => Object.assign(new Error(MSG[code] || MSG.server), { code });
  const read = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } };
  const write = s => { try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch (e) {} };

  async function call(path, body, token) {
    let res;
    try {
      res = await fetch(URL_ + path, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + (token || KEY), 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
    } catch (e) { throw fail('network'); }
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  }
  async function address(name) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name.toLowerCase()));
    return 'u' + [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40) + '@id.example.com';
  }
  function keep(data) {
    write({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in });
    return data.access_token;
  }
  async function token() {
    const s = read();
    if (!s || !s.refresh_token) return null;
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    const r = await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    if (r.ok) return keep(r.data);
    if (r.status === 400 || r.status === 401 || r.status === 403) write(null);
    return null;
  }
  const clean = v => String(v || '').normalize('NFC').trim();
  async function login(username, password) {
    const name = clean(username);
    if (!NAME.test(name)) throw fail('name');
    const r = await call('/auth/v1/token?grant_type=password', { email: await address(name), password });
    if (!r.ok) throw fail(r.status === 429 ? 'limit' : r.status === 400 ? 'wrong' : 'server');
    keep(r.data);
    return { name: r.data.user.user_metadata.username || name };
  }
  async function signup(username, password) {
    const name = clean(username);
    if (!NAME.test(name)) throw fail('name');
    if (String(password).length < 6) throw fail('password');
    const r = await call('/functions/v1/hub-signup', { username: name, password });
    if (!r.ok) throw fail(r.data && r.data.error);
    return login(name, password);
  }
  async function logout() {
    const t = await token().catch(() => null);
    write(null);
    if (t) await call('/auth/v1/logout?scope=local', {}, t).catch(() => {});
  }
  function user() {
    const s = read();
    return s && s.user ? { id: s.user.id, name: (s.user.user_metadata || {}).username || '' } : null;
  }
  // 게임별 내부 로그인 정보를 받는다.
  async function bridge(path) {
    const t = await token();
    if (!t) throw fail('wrong');
    const r = await call(path, {}, t);
    if (!r.ok) throw fail('server');
    return r.data;
  }
  // 랭킹: 읽기는 누구나, 올리기는 로그인한 사람만
  async function rpc(name, body, needLogin) {
    const t = await token().catch(() => null);
    if (needLogin && !t) throw fail('wrong');
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (t) headers.Authorization = 'Bearer ' + t;
    let res;
    try {
      res = await fetch(URL_ + '/rest/v1/rpc/' + name, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    } catch (e) { throw fail('network'); }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const m = data && data.message;
      throw fail({ 'not enough gold': 'gold', 'login required': 'wrong', 'too fast': 'fast', 'max level': 'max', 'max quantity': 'max' }[m] || 'server');
    }
    return data;
  }
  window.Hub = {
    NAME, address, login, signup, logout, user, token,
    submitScore: (game, score) => rpc('hub_submit_score', { p_game: game, p_score: Math.round(score) }, true),
    leaderboard: (game, limit) => rpc('hub_leaderboard', { p_game: game, p_limit: limit || 10 }),
    allRankings: limit => rpc('hub_all_rankings', { p_limit: limit || 10 }),
    totalRanking: limit => rpc('hub_total_ranking', { p_limit: limit || 50 }),
    // 모든 게임이 같이 쓰는 지갑(허브 골드)
    wallet: () => rpc('hub_wallet', {}, true),
    shopList: game => rpc('hub_shop_list', { p_game: game }),
    shopBuy: (game, item) => rpc('hub_shop_buy', { p_game: game, p_item: item }, true),
    shopUse: (game, items) => rpc('hub_shop_use', { p_game: game, p_items: items }, true),
    dailyClaim: () => rpc('hub_daily_claim', {}, true),
    forgeTable: () => rpc('hub_forge_table', {}),
    forgeUp: protect => rpc('hub_forge_up', { p_protect: !!protect }, true),
    forgeSell: () => rpc('hub_forge_sell', {}, true),
    // 예전 게임(테트리스·똥피하기·방탈출): 이름은 허브 아이디로 정해짐 → 겹치지 않음
    legacySubmit: (game, score, extra) => rpc('hub_legacy_submit', { p_game: game, p_score: Math.round(score), p_extra: extra || {} }, true),
    sudokuClaim: runId => rpc('hub_sudoku_claim', { p_run_id: runId }, true),
    // 예전 자체 계정 옮기기 (2027-01-15까지, 주인만: 예전 아이디·비밀번호 확인 → 기록을 게임 모음 계정으로 → 예전 계정 삭제)
    importDeadline: '2027-01-15',
    importCodeBeat: (nick, pass) => rpc('hub_bb_import', { p_nick: nick, p_pass: pass }, true),
    importRope: (id, pass, finish) => rpc('hub_rope_import', { p_id: id, p_pass: pass, p_finish: !!finish }, true),
    async importLastWave(username, password) {
      const t = await token().catch(() => null);
      if (!t) throw fail('wrong');
      const r = await call('/functions/v1/accounts', { action: 'hubImport', hubToken: t, username, password });
      return r.data || { ok: false };
    },
    // 관리자(연결된 코드비트 계정이 관리자): 아직 옮기지 않은 예전 계정의 비밀번호 초기화
    amAdmin: () => rpc('hub_am_admin', {}, true).then(v => v === true).catch(() => false),
    resetRopePassword: (id, pw) => rpc('hub_rope_admin_reset', { p_id: id, p_new: pw }, true),
    async resetLastWavePassword(username, newPassword) {
      const t = await token().catch(() => null);
      if (!t) throw fail('wrong');
      const r = await call('/functions/v1/accounts', { action: 'adminResetPassword', hubToken: t, username, newPassword });
      return r.data || { ok: false };
    },
    codeBeat: () => bridge('/rest/v1/rpc/hub_bb_session'),
    ropeEscape: () => bridge('/rest/v1/rpc/hub_rope_session'),
    lastWave: () => bridge('/functions/v1/hub-lw-session'),
  };
})();
