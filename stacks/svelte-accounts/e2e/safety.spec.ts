import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { Pool } from 'pg';
import { codeFor, logs, mail, origin, owner, post, secret, serve, test } from './fixture.js';

const maja = 'maja@example.invalid';
const ida = 'ida@example.invalid';
const send = (client: APIRequestContext, email = maja) => post(client, '/?/send', { email });
const verify = (client: APIRequestContext, code: string, email = maja) => post(client, '/?/verify', { email, code });
const wrong = (code: string) => code === '00000000' ? '11111111' : '00000000';

async function login(client: APIRequestContext, email = maja) {
	await send(client, email);
	const response = await verify(client, await codeFor(email), email);
	expect(response.status()).toBe(303);
	const profile = await client.get('/account', { maxRedirects: 0 });
	expect(profile.status()).toBe(200);
	expect(profile.headers()['cache-control']).toContain('no-store');
}

async function account(db: Pool, email = maja) {
	const { rows: [user] } = await db.query('SELECT id FROM "user" WHERE email = $1', [email]);
	return user.id as string;
}

async function sessions(db: Pool, id: string) {
	return (await db.query('SELECT 1 FROM session WHERE "userId" = $1', [id])).rowCount;
}

test('the installer chooses the owner even when someone else signs up first', async ({ request, page, db }) => {
	await login(request);
	const id = await account(db);
	expect((await request.get('/owner')).status(), 'first user has no owner rights').toBe(403);
	await login(page.request, owner);
	expect(await (await page.request.get('/owner')).text()).toContain(maja);
	const ownerId = await account(db, owner);
	for (const action of ['close', 'revoke']) {
		const response = await post(request, '/owner?/' + action, { id: ownerId, confirm: 'yes' });
		expect(response.status(), 'owner actions are private').toBe(403);
		// A forbidden page load after a successful action could also produce a 403.
		expect(await sessions(db, ownerId), 'owner actions are private').toBe(1);
	}
	expect(await sessions(db, id)).toBe(1);
	expect((await page.request.get('/owner', { maxRedirects: 0 })).status()).toBe(200);
});

test('a guessed private page protects both the read and the write', async ({ request, page, db }) => {
	await login(request);
	const path = '/note/' + await account(db);
	const note = 'Min private tekst';
	expect((await post(request, path + '?/save', { note })).status()).toBe(200);
	expect(await (await request.get(path)).text()).toContain(note);
	const other = page.request;
	expect((await other.get(path, { maxRedirects: 0 })).status()).toBe(303);
	await login(other, ida);
	const read = await other.get(path);
	expect.soft(read.status(), 'private read').toBe(404);
	expect.soft(await read.text()).not.toContain(note);
	const change = await post(other, path + '?/save', { note: 'Ny tekst' });
	expect.soft(change.status(), 'private write').toBe(404);
	expect(await (await request.get(path)).text(), 'private write').toContain(note);
});

test('only one submission of a code can succeed', async ({ request, page, db }) => {
	await send(request);
	expect((await db.query('SELECT 1 FROM "user"')).rowCount).toBe(0);
	const code = await codeFor(maja);
	const attempts = await Promise.all([verify(request, code), verify(page.request, code)]);
	expect(attempts.map(r => r.status()).sort(), 'code already used').toEqual([303, 400]);
	expect((await verify(request, code)).status(), 'code already used').toBe(400);
	expect(await sessions(db, await account(db))).toBe(1);
});

test('codes last five minutes and are stored as keyed digests', async ({ request, db }) => {
	await send(request);
	const code = await codeFor(maja);
	const { rows: [row] } = await db.query(
		'SELECT value, extract(epoch from "expiresAt" - "createdAt")::int AS seconds FROM verification'
	);
	expect(/^[a-f0-9]{64}:0$/.test(row.value), 'code is hidden').toBe(true);
	expect(row.seconds, 'short lifetime').toBeLessThanOrEqual(300);
	expect(row.seconds).toBeGreaterThan(295);
	await db.query('UPDATE verification SET "expiresAt" = now() - interval \'1 second\'');
	expect((await verify(request, code)).status(), 'expired code').toBe(400);
});

test('three mistakes invalidate the code', async ({ request }) => {
	await send(request);
	const code = await codeFor(maja);
	for (let n = 0; n < 3; n++) expect((await verify(request, wrong(code))).status()).toBe(400);
	expect((await verify(request, code)).status(), 'three mistakes').toBe(400);
});

test('one address has a send limit even with different casing', async ({ request, db }) => {
	for (let n = 0; n < 3; n++) await send(request);
	expect(mail.mails).toHaveLength(3);
	await send(request, maja.toUpperCase());
	expect(mail.mails, 'address send limit').toHaveLength(3);
	await db.query('UPDATE attempts SET until = now()');
	await send(request);
	expect(mail.mails).toHaveLength(4);
});

test('one sender has a send limit across addresses', async ({ request }) => {
	for (let n = 0; n < 13; n++) await send(request, `maja${n}@example.invalid`);
	expect(mail.mails, 'sender send limit').toHaveLength(12);
});

test('behind the gateway each visitor has their own limit', async ({ request }) => {
	const site = 'https://app.example.invalid';
	const stop = await serve(3918, site, true);
	// The gateway adds the address it saw last. A visitor can only write in front of it.
	const from = (address: string, n: number) => request.post('http://127.0.0.1:3918/?/send', {
		headers: { origin: site, accept: 'text/html', 'x-forwarded-for': address },
		form: { email: `maja${n}@example.invalid` }
	});
	try {
		for (let n = 0; n < 13; n++) await from('198.51.100.7', n);
		expect(mail.mails).toHaveLength(12);
		await from('203.0.113.9, 198.51.100.7', 13);
		expect(mail.mails, 'a made-up address changes nothing').toHaveLength(12);
		await from('203.0.113.9', 14);
		expect(mail.mails, 'own limit per visitor').toHaveLength(13);
	} finally {
		await stop();
	}
});

for (const scope of ['address', 'sender']) {
	test('verification limit per ' + scope + ' survives fresh codes', async ({ request, db }) => {
		const sender = scope === 'sender';
		for (let n = 0; n < (sender ? 20 : 6); n++) {
			const email = sender ? `ida${n}@example.invalid` : maja.toUpperCase();
			expect((await verify(request, '12345678', email)).status()).toBe(400);
		}
		await send(request);
		const code = await codeFor(maja);
		expect((await verify(request, code)).status(), scope + ' verification limit').toBe(400);
		await db.query('UPDATE attempts SET until = now()');
		expect((await verify(request, code)).status()).toBe(303);
	});
}

async function answer(response: APIResponse) {
	const headers = response.headers();
	return [response.status(), headers.location, headers['set-cookie'], await response.text()];
}

test('the same answers before and after registration and when mail fails', async ({ request, page }) => {
	const first = await answer(await send(request));
	expect(mail.mails[0]).toMatchObject({
		FromEmailAddress: '"demo-app" <login@example.invalid>',
		Destination: { ToAddresses: [maja] },
		TenantName: 'demo-app',
		ConfigurationSetName: 'mail-sender-demo-app'
	});
	const code = await codeFor(maja);
	const mistake = await answer(await verify(request, wrong(code)));
	expect((await verify(request, code)).status()).toBe(303);
	const returning = await answer(await send(page.request));
	expect(returning, 'same account answer').toEqual(first);
	const other = await codeFor(maja);
	expect(await answer(await verify(page.request, wrong(other)))).toEqual(mistake);
	mail.refuse = true;
	expect(await answer(await send(page.request))).toEqual(first);
	expect(await answer(await send(page.request))).toEqual(first);
});

test('the database sets a firm end to a session', async ({ request, db }) => {
	await login(request);
	await db.query('UPDATE session SET "expiresAt" = now() - interval \'1 second\'');
	expect((await request.get('/account', { maxRedirects: 0 })).status()).toBe(303);
});

test('signing out ends the current session on the server', async ({ request, db }) => {
	await login(request);
	const id = await account(db);
	expect(await sessions(db, id)).toBe(1);
	expect((await post(request, '/account?/logout', {})).status()).toBe(303);
	expect(await sessions(db, id), 'end signed-out session').toBe(0);
	expect((await request.get('/account', { maxRedirects: 0 })).status()).toBe(303);
});

test('deleting a profile removes the note, pending code and all sessions', async ({ db, page, request }) => {
	await login(request);
	await login(page.request);
	const id = await account(db);
	expect(await sessions(db, id)).toBe(2);
	await post(request, '/note/' + id + '?/save', { note: 'Hej' });
	await send(page.request);
	const pending = await codeFor(maja);
	expect((await post(request, '/account?/delete', {})).status()).toBe(400);
	expect((await post(request, '/account?/delete', { confirm: 'yes' })).status()).toBe(303);
	expect(await sessions(db, id), 'end deleted sessions').toBe(0);
	expect((await page.request.get('/account', { maxRedirects: 0 })).status()).toBe(303);
	for (const sql of ['SELECT 1 FROM notes', 'SELECT 1 FROM "user"', 'SELECT 1 FROM verification']) {
		expect((await db.query(sql)).rowCount).toBe(0);
	}
	expect((await verify(page.request, pending)).status()).toBe(400);
});

for (const action of ['revoke', 'close']) {
	test('owner can ' + action + ' across devices', async ({ db, request, page, playwright }) => {
		await login(request);
		await login(page.request);
		const id = await account(db);
		expect(await sessions(db, id)).toBe(2);
		const admin = await playwright.request.newContext({ baseURL: origin });
		try {
			await login(admin, owner);
			expect((await post(admin, '/owner?/' + action, { id, confirm: 'yes' })).status()).toBe(200);
			expect(await sessions(db, id), action + ' on every device').toBe(0);
			for (const browser of [request, page.request]) {
				expect((await browser.get('/account', { maxRedirects: 0 })).status()).toBe(303);
			}
			await send(request);
			const next = await verify(request, await codeFor(maja));
			expect(next.status(), 'closed stays closed').toBe(action === 'close' ? 400 : 303);
			expect(await sessions(db, await account(db, owner))).toBe(1);
		} finally {
			await admin.dispose();
		}
	});
}

test('the public HTTPS cookie is private, host only and short lived', async ({ request }) => {
	// Model TLS termination at the gateway. All traffic stays on this machine.
	const site = 'https://app.example.invalid';
	const stop = await serve(3918, site);
	try {
		const endpoint = 'http://127.0.0.1:3918/?/';
		await post(request, endpoint + 'send', { email: maja }, site);
		const response = await post(request, endpoint + 'verify', { email: maja, code: await codeFor(maja) }, site);
		expect(response.status()).toBe(303);
		const cookie = response.headers()['set-cookie'];
		expect(cookie, 'scripts cannot read').toMatch(/; HttpOnly/i);
		expect(cookie, 'never over HTTP').toMatch(/; Secure/i);
		expect(cookie, 'same site only').toMatch(/; SameSite=Strict/i);
		expect(cookie).not.toMatch(/; Domain=/i);
		expect(cookie).toMatch(/; Max-Age=28800/i);
	} finally {
		await stop();
	}
});

test('another site cannot send forms', async ({ request, db }) => {
	const other = 'https://other.example.invalid';
	const refuse = async (path: string, data = {}) => {
		expect((await post(request, path, data, other)).status(), 'refuse cross-site changes').toBe(403);
	};
	await refuse('/?/send', { email: maja });
	expect(mail.mails).toHaveLength(0);
	await send(request);
	const code = await codeFor(maja);
	await refuse('/?/verify', { email: maja, code });
	expect((await verify(request, code)).status()).toBe(303);
	const id = await account(db);
	await refuse('/note/' + id + '?/save', { note: 'Hej' });
	await refuse('/account?/save', { name: 'Ida Eksempel' });
	await refuse('/account?/logout');
	await refuse('/account?/delete', { confirm: 'yes' });
	await login(request, owner);
	await refuse('/owner?/close', { id, confirm: 'yes' });
	await refuse('/owner?/revoke', { id });
	expect(await sessions(db, id)).toBe(1);
});

test('no secrets in server output on success or a provider error', async ({ db, request }) => {
	await login(request);
	const code = await codeFor(maja);
	const { rows: [{ token }] } = await db.query('SELECT token FROM session');
	const name = 'Maja Eksempel';
	await post(request, '/account?/save', { name });
	mail.refuse = true;
	await send(request);
	await expect.poll(() => logs).toContain('Mail delivery failed');
	for (const part of [maja, 'example.invalid', name, code, secret, token, 'FromEmailAddress', 'postgresql://']) {
		expect(logs.includes(part), 'private log contents').toBe(false);
	}
});
