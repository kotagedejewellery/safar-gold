const base = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(base.hostname)) throw new Error('Loopback test server required');
const { SAFAR_UI_KIOSK_EMAIL: email, SAFAR_UI_KIOSK_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('Synthetic kiosk account required');
const headers = { 'content-type': 'application/json', origin: base.origin, 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 200) + 1}` };
const login = await fetch(new URL('/api/auth/sign-in/email', base), { method: 'POST', headers, body: JSON.stringify({ email, password }) });
if (!login.ok) throw new Error(`Synthetic login failed: ${login.status}`);
const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
const direct = await fetch(new URL('/api/auth/sign-out', base), { method: 'POST', headers: { ...headers, cookie }, body: '{}' });
if (direct.status !== 403) throw new Error(`Unverified standard logout was not rejected: ${direct.status}`);
for (const path of ['/api/auth/revoke-session', '/api/auth/revoke-sessions']) {
	const response = await fetch(new URL(path, base), { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify({ token: 'unused' }) });
	if (response.status !== 403) throw new Error(`Kiosk session revocation bypass was not rejected: ${path} ${response.status}`);
}
const logout = (body) => fetch(new URL('/api/auth/kiosk-sign-out', base), { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify(body) });
for (const input of [{}, { password: 'incorrect-password' }]) {
	const response = await logout(input);
	if (response.status !== 400) throw new Error(`Unverified logout was not rejected: ${response.status}`);
	const state = await fetch(new URL('/kios/state', base), { headers: { cookie } });
	if (!(await state.json()).active) throw new Error('Session ended after unverified logout');
}
const accepted = await logout({ password });
if (!accepted.ok) throw new Error(`Verified logout failed: ${accepted.status}`);
const state = await fetch(new URL('/kios/state', base), { headers: { cookie } });
if ((await state.json()).active) throw new Error('Session remained active after verified logout');
const expired = await logout({ password });
if (expired.status !== 401) throw new Error(`Expired session was not rejected: ${expired.status}`);
const again = await fetch(new URL('/api/auth/sign-in/email', base), { method: 'POST', headers, body: JSON.stringify({ email, password }) });
if (!again.ok) throw new Error(`Kiosk re-login failed: ${again.status}`);
const newCookie = again.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
const sessionResponse = await fetch(new URL('/api/auth/get-session', base), { headers: { ...headers, cookie: newCookie } });
if ((await sessionResponse.json())?.user?.role !== 'kiosk') throw new Error('Re-login did not retain kiosk role');
let limited = false;
for (let i = 0; i < 6; i++) {
	const response = await fetch(new URL('/api/auth/kiosk-sign-out', base), { method: 'POST', headers: { ...headers, cookie: newCookie }, body: JSON.stringify({ password: 'incorrect-password' }) });
	if (response.status === 429) { limited = true; break; }
	if (response.status !== 400) throw new Error(`Unexpected failed attempt status: ${response.status}`);
}
if (!limited) throw new Error('Repeated kiosk password attempts were not rate limited');
const stillActive = await fetch(new URL('/kios/state', base), { headers: { cookie: newCookie } });
if (!(await stillActive.json()).active) throw new Error('Rate limiting ended the kiosk session');
console.log('Kiosk logout: password verification, expired session, re-login and rate limit passed.');
