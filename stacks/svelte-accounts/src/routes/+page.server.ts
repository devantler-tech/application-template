import { fail, redirect } from '@sveltejs/kit';
import { auth, digest, language } from '#lib/server/auth.js';
import { database } from '#lib/server/database.js';
import { emailAddress } from '#lib/server/settings.js';
import type { Actions } from './$types';

// One atomic counter per key, shared across processes and restarts.
async function count(key: string, limit: number) {
	const { rowCount } = await database().query(
		`INSERT INTO attempts VALUES ($1, 1, now() + interval '5 minutes')
		 ON CONFLICT (key) DO UPDATE SET
		   tries = CASE WHEN attempts.until <= now() THEN 1 ELSE attempts.tries + 1 END,
		   until = CASE WHEN attempts.until <= now() THEN excluded.until ELSE attempts.until END
		 WHERE attempts.until <= now() OR attempts.tries < $2`,
		[digest(key), limit]
	);
	return rowCount === 1;
}

async function allowed(action: 'send' | 'verify', email: string, sender: string) {
	return await count(action + ':sender:' + sender, action === 'send' ? 12 : 20) &&
		await count(action + ':address:' + email, action === 'send' ? 3 : 6);
}

export const actions = {
	send: async ({ request, getClientAddress }) => {
		const input = (await request.formData()).get('email');
		const email = emailAddress(input);
		if (!email) return fail(400, { email: typeof input === 'string' ? input.slice(0, 254) : '', error: 'email' as const });
		if (await allowed('send', email, getClientAddress())) {
			await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } })
				.catch(() => console.error('Code request failed'));
		}
		return { email };
	},
	verify: async ({ request, getClientAddress, url }) => {
		const data = await request.formData();
		const email = emailAddress(data.get('email'));
		const otp = data.get('code');
		const invalid = fail(400, { email, error: 'code' as const });
		if (!email || typeof otp !== 'string' || !/^\d{8}$/.test(otp) ||
			!await allowed('verify', email, getClientAddress())) return invalid;
		const closed = await database().query('SELECT 1 FROM "user" WHERE email = $1 AND closed', [email]);
		if (closed.rowCount) return invalid;
		try {
			await auth.api.signInEmailOTP({ body: { email, otp } });
		} catch {
			return invalid;
		}
		redirect(303, '/account?lang=' + language(url));
	}
} satisfies Actions;
