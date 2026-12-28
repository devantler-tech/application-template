import { resolve } from '$app/paths';
import { redirect } from '@sveltejs/kit';
import { listEntries } from '#lib/server/store.js';
import { endSession, requireTeam } from '#lib/server/team-session.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	await requireTeam(cookies);
	const entries = await listEntries();
	return {
		entries: entries.map(({ submission_id, name, email, created_at }) => ({
			id: submission_id, name, email, received: created_at.toISOString()
		}))
	};
};

export const actions = {
	logout: async ({ cookies, url }) => {
		await endSession(cookies, url);
		redirect(303, resolve('/team/login'));
	}
} satisfies Actions;
