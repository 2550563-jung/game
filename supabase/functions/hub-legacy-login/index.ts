// 예전 게임 계정(라스트 웨이브·코드비트·줄줄이 방탈출)의 아이디·비밀번호로 로그인하면 통합 계정으로 옮긴다.
// - action "create": 로그인 전. 예전 계정이 맞으면 같은(또는 새로 고른) 아이디·비밀번호로 통합 계정을 만들고
//   예전 게임 계정을 그 통합 계정에 그대로 연결한다. (기록을 복사하지 않고 그 계정을 계속 씀)
// - action "attach": 이미 통합 계정으로 로그인한 사람. 같은 아이디·비밀번호의 예전 계정이 있으면 붙인다.
// 2027-01-15 0시(한국)까지만. JWT 검사는 attach 에서 auth.getUser 로 직접 한다.
import { createClient } from 'npm:@supabase/supabase-js@2';

const DEADLINE = Date.parse('2027-01-15T00:00:00+09:00');
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const enc = new TextEncoder();
const NAME = /^[가-힣A-Za-z0-9_]{2,12}$/;
const GAME_KO: Record<string, string> = { 'last-wave': '라스트 웨이브', 'code-beat': '코드비트', 'rope-escape': '줄줄이 방탈출' };

function b64uToBytes(v: string) {
  const s = v.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(v.length / 4) * 4, '=');
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64u(b: Uint8Array) {
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
async function pbkdf2(pw: string, salt: string, it: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64uToBytes(salt), iterations: it }, key, 256);
  return bytesToB64u(new Uint8Array(bits));
}
function same(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b); let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

// 이름·비밀번호가 맞고 아직 아무 통합 계정에도 연결 안 된 예전 계정들: { game: ref }
async function findLegacy(db: any, name: string, pw: string) {
  const found: Record<string, string> = {};
  const key = name.normalize('NFKC').trim().toLowerCase();
  const { data: lw } = await db.from('game_accounts').select('id,password_salt,password_hash,password_iterations').eq('username_key', key).maybeSingle();
  if (lw && lw.password_salt && lw.password_hash) {
    const h = await pbkdf2(pw, lw.password_salt, Number(lw.password_iterations) || 180000);
    if (same(h, lw.password_hash)) {
      const { data: link } = await db.from('hub_game_links').select('user_id').eq('game', 'last-wave').eq('ref', lw.id).maybeSingle();
      if (!link) found['last-wave'] = lw.id;
    }
  }
  const { data: other } = await db.rpc('hub_legacy_check', { p_name: name, p_pass: pw });
  Object.assign(found, other || {});
  return found;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (Date.now() >= DEADLINE) return reply(410, { error: 'closed' });
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? 'create');
  const username = String(body?.username ?? '').normalize('NFC').trim();
  const password = String(body?.password ?? '');
  if (!username || !password || password.length > 72) return reply(400, { error: 'wrong' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  let uid = '', name = username, limitKey = `legacy-ip:${ip}`, max = 20;
  if (action === 'attach') {
    // 로그인한 본인 아이디의 예전 계정만, 사람마다 15분에 10번까지
    const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await db.auth.getUser(jwt);
    if (!auth?.user) return reply(401, { error: 'login' });
    uid = auth.user.id;
    name = String(auth.user.user_metadata?.username ?? '');
    if (!name || name.toLowerCase() !== username.toLowerCase()) return reply(200, { ok: false, error: 'wrong' });
    limitKey = `legacy-user:${uid}`; max = 10;
  }
  const { data: wait } = await db.rpc('lw_auth_retry_after', { p_key: limitKey, p_max: max });
  if (Number(wait) > 0) return reply(429, { error: 'limit', minutes: Math.ceil(Number(wait) / 60) });

  const found = await findLegacy(db, name, password);
  const games = Object.keys(found);
  if (!games.length) {
    await db.rpc('lw_auth_record_failure', { p_key: limitKey, p_window_seconds: 900 });
    return reply(action === 'attach' ? 200 : 401, { ok: false, error: 'wrong' });
  }

  if (action !== 'attach') {
    // 통합 계정 아이디·비밀번호: 기본은 예전 것 그대로, 안 맞으면 새로 받는다
    const hubName = String(body?.newUsername || username).normalize('NFC').trim();
    const hubPw = String(body?.newPassword || password);
    const gameList = games.map((g) => GAME_KO[g]);
    if (!NAME.test(hubName)) return reply(200, { ok: false, need: 'name', games: gameList });
    if (hubPw.length < 6 || hubPw.length > 72) return reply(200, { ok: false, need: 'password', games: gameList });
    const hash = await crypto.subtle.digest('SHA-256', enc.encode(hubName.toLowerCase()));
    const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
    const { data, error } = await db.auth.admin.createUser({ email: `u${hex}@id.example.com`, password: hubPw, email_confirm: true, user_metadata: { username: hubName } });
    if (error) {
      if (error.code === 'email_exists') return reply(200, { ok: false, need: 'name', taken: true, games: gameList });
      console.error(error); return reply(500, { error: 'server' });
    }
    const { error: pe } = await db.from('hub_profiles').insert({ user_id: data.user.id, username: hubName });
    if (pe) {
      await db.auth.admin.deleteUser(data.user.id);
      return reply(200, { ok: false, need: 'name', taken: true, games: gameList });
    }
    uid = data.user.id;
    await db.from('hub_signup_log').insert({ ip });
  }

  const moved: string[] = [], later: string[] = [];
  for (const g of games) {
    const ref = found[g];
    const { data: mine } = await db.from('hub_game_links').select('ref').eq('user_id', uid).eq('game', g).maybeSingle();
    if (!mine) {
      const { error } = await db.from('hub_game_links').insert({ user_id: uid, game: g, ref });
      if (error) { console.error(g, error); later.push(GAME_KO[g]); } else moved.push(GAME_KO[g]);
      continue;
    }
    // 이미 그 게임을 통합 계정으로 해 본 사람: 기존 합치기 기능 사용
    let r: any = null;
    if (g === 'last-wave') r = await db.rpc('hub_lw_merge', { p_uid: uid, p_old: ref });
    else if (g === 'code-beat') r = await db.rpc('hub_bb_merge', { p_old: ref, p_new: mine.ref });
    if (r && !r.error) moved.push(GAME_KO[g]); else { if (r?.error) console.error(g, r.error); later.push(GAME_KO[g]); }
  }
  return reply(200, { ok: true, moved, later, username: action === 'attach' ? undefined : String(body?.newUsername || username).normalize('NFC').trim() });
});
