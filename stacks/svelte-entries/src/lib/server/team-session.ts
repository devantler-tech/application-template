import { TEAM_ACCESS_KEY } from '$app/env/private';
import { error, redirect, type Cookies } from '@sveltejs/kit';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { database } from './database.js';

const cookie = 'team_session';
const sessionSeconds = 8 * 60 * 60;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;

function digest(value: string) {
	return createHash('sha256').update(value).digest();
}

function configuredKey() {
	const key = TEAM_ACCESS_KEY;
	return key && tokenFormat.test(key) ? key : undefined;
}

function sessionHash(token: string, key: string) {
	return createHmac('sha256', key).update(token).digest('hex');
}

export async function startSession(accessKey: FormDataEntryValue | null, cookies: Cookies, url: URL) {
	const configured = configuredKey();
	if (!configured) {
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
		[sessionHash(token, configured), sessionSeconds]
	);
	cookies.set(cookie, token, { path: '/team', httpOnly: true, secure, sameSite: 'lax', maxAge: sessionSeconds });
	return true;
}

export async function requireTeam(cookies: Cookies) {
	const token = cookies.get(cookie);
	const configured = configuredKey();
	if (!token || !tokenFormat.test(token) || !configured) redirect(303, '/team/login');
	const { rowCount } = await database().query(
		'SELECT 1 FROM team_sessions WHERE token_hash = $1 AND expires_at > now()',
		[sessionHash(token, configured)]
	);
	if (rowCount !== 1) redirect(303, '/team/login');
}

export async function endSession(cookies: Cookies, url: URL) {
	const token = cookies.get(cookie);
	const configured = configuredKey();
	if (token && tokenFormat.test(token) && configured) {
		await database().query('DELETE FROM team_sessions WHERE token_hash = $1', [sessionHash(token, configured)]);
	}
	cookies.delete(cookie, { path: '/team', secure: url.protocol === 'https:' });
}
