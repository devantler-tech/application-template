import { env } from '$env/dynamic/private';
import { error, redirect, type Cookies } from '@sveltejs/kit';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { database } from './store';

const cookie = 'team_session';
const sessionSeconds = 8 * 60 * 60;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;

function digest(value: string) {
	return createHash('sha256').update(value).digest();
}

export async function startSession(accessKey: FormDataEntryValue | null, cookies: Cookies, url: URL) {
	const configured = env.TEAM_ACCESS_KEY;
	if (!configured || !tokenFormat.test(configured)) {
		error(503, 'Set up team access before signing in');
	}
	if (typeof accessKey !== 'string' || !tokenFormat.test(accessKey) ||
		!timingSafeEqual(digest(accessKey), digest(configured))) return false;

	const secure = url.protocol === 'https:';
	if (!secure && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
		error(503, 'Team sign-in requires HTTPS');
	}
	const token = randomBytes(32).toString('base64url');
	await database().query(
		'INSERT INTO team_sessions (token_hash, expires_at) VALUES ($1, now() + make_interval(secs => $2))',
		[digest(token).toString('hex'), sessionSeconds]
	);
	cookies.set(cookie, token, { path: '/team', httpOnly: true, secure, sameSite: 'lax', maxAge: sessionSeconds });
	return true;
}

export async function requireTeam(cookies: Cookies) {
	const token = cookies.get(cookie);
	if (!token || !tokenFormat.test(token)) redirect(303, '/team/login');
	const { rowCount } = await database().query(
		'SELECT 1 FROM team_sessions WHERE token_hash = $1 AND expires_at > now()',
		[digest(token).toString('hex')]
	);
	if (rowCount !== 1) redirect(303, '/team/login');
}

export async function endSession(cookies: Cookies, url: URL) {
	const token = cookies.get(cookie);
	if (token && tokenFormat.test(token)) {
		await database().query('DELETE FROM team_sessions WHERE token_hash = $1', [digest(token).toString('hex')]);
	}
	cookies.delete(cookie, { path: '/team', secure: url.protocol === 'https:' });
}
