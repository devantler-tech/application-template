import { ACCOUNT_FROM, BETTER_AUTH_SECRET, CONTACT_PROJECT, ORIGIN, OWNER_EMAIL } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { createHmac } from 'node:crypto';
import { database, transaction } from './database.js';
import { sendMail } from './mail.js';
import { emailAddress, secureOrigin } from './settings.js';

export function language(url: URL) {
	return url.searchParams.get('lang') === 'en' ? 'en' as const : 'da' as const;
}

export function digest(value: string) {
	return createHmac('sha256', BETTER_AUTH_SECRET).update(value).digest('hex');
}

// Only server actions call the API. There is no public auth router.
function configure() {
	if (!emailAddress(ACCOUNT_FROM) || !emailAddress(OWNER_EMAIL) || !CONTACT_PROJECT || !/^[\w-]{43}$/.test(BETTER_AUTH_SECRET)) {
		throw new Error('Set ACCOUNT_FROM, OWNER_EMAIL, CONTACT_PROJECT and a random 32-byte BETTER_AUTH_SECRET in base64url.');
	}
	return betterAuth({
		baseURL: ORIGIN,
		secret: BETTER_AUTH_SECRET,
		database: database(),
		logger: { disabled: true },
		telemetry: { enabled: false },
		session: { expiresIn: 8 * 3600, disableSessionRefresh: true },
		user: { additionalFields: { closed: { type: 'boolean', defaultValue: false, input: false } } },
		advanced: {
			useSecureCookies: secureOrigin(ORIGIN),
			defaultCookieAttributes: { httpOnly: true, sameSite: 'strict' },
			ipAddress: { disableIpTracking: true }
		},
		plugins: [
			emailOTP({
				otpLength: 8,
				expiresIn: 300,
				allowedAttempts: 3,
				storeOTP: { hash: async (code) => digest('code:' + code) },
				async sendVerificationOTP({ email, otp }) {
					const da = language(getRequestEvent().url) === 'da';
					await sendMail({
						from: CONTACT_PROJECT,
						address: emailAddress(ACCOUNT_FROM),
						to: email,
						subject: da ? 'Din kode' : 'Your sign-in code',
						text: da ? `Din kode er ${otp}. Den gælder i fem minutter.` :
							`Your code is ${otp}. It works for five minutes.`
					});
				}
			}),
			sveltekitCookies(getRequestEvent)
		]
	});
}

export let auth: ReturnType<typeof configure>;

export async function initialise() {
	auth = configure();
	await transaction(async (client) => {
		await client.query("SELECT pg_advisory_xact_lock(hashtext('accounts_migrations'))");
		const { runMigrations } = await getMigrations(auth.options);
		await runMigrations();
		await client.query(`
			CREATE TABLE IF NOT EXISTS notes (
				author text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
				body text NOT NULL
			);
			CREATE TABLE IF NOT EXISTS attempts (
				key text PRIMARY KEY, tries integer NOT NULL, until timestamptz NOT NULL
			);
		`);
	});
}

export async function current({ request, url }: RequestEvent) {
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session || session.user.closed || !session.user.emailVerified) redirect(303, '/?lang=' + language(url));
	const { id, email, name } = session.user;
	return { user: { id, email, name }, owner: email === emailAddress(OWNER_EMAIL) };
}

export async function requireOwner(event: RequestEvent) {
	const { user, owner } = await current(event);
	if (!owner) error(403);
	return user.id;
}
