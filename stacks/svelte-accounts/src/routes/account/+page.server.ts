import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { auth, current, language } from '#lib/server/auth.js';
import { transaction } from '#lib/server/database.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = current;

async function logout({ request, url }: RequestEvent) {
	await auth.api.signOut({ headers: request.headers });
	redirect(303, '/?lang=' + language(url));
}

export const actions = {
	save: async (event) => {
		await current(event);
		const name = (await event.request.formData()).get('name');
		if (typeof name !== 'string' || !name.trim() || name.length > 120) return fail(400, { error: true });
		await auth.api.updateUser({ headers: event.request.headers, body: { name: name.trim() } });
		return { saved: true };
	},
	delete: async (event) => {
		const { user } = await current(event);
		if ((await event.request.formData()).get('confirm') !== 'yes') return fail(400, { error: true });
		await transaction(async (client) => {
			await client.query('DELETE FROM verification WHERE identifier = $1', ['sign-in-otp-' + user.email]);
			// Foreign keys remove the note and every session with the user.
			await client.query('DELETE FROM "user" WHERE id = $1', [user.id]);
		});
		return logout(event);
	},
	logout
} satisfies Actions;
