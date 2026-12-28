import { resolve } from '$app/paths';
import { fail, redirect } from '@sveltejs/kit';
import { startSession } from '#lib/server/team-session.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
};

export const actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		if (!await startSession(data.get('accessKey'), cookies, url)) {
			return fail(400, { message: 'That access key did not match.' });
		}
		redirect(303, resolve('/team'));
	}
} satisfies Actions;
