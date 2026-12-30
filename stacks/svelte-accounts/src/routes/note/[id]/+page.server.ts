import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { current } from '#lib/server/auth.js';
import { database } from '#lib/server/database.js';
import type { Actions, PageServerLoad } from './$types';

async function author(event: RequestEvent) {
	const { user } = await current(event);
	if (event.params.id !== user.id) error(404);
	return user.id;
}

export const load: PageServerLoad = async (event) => {
	const id = await author(event);
	const { rows } = await database().query<{ body: string }>('SELECT body FROM notes WHERE author = $1', [id]);
	return { note: rows[0]?.body ?? '' };
};

export const actions = {
	save: async (event) => {
		const id = await author(event);
		const value = (await event.request.formData()).get('note');
		const note = typeof value === 'string' ? value.replaceAll('\r\n', '\n') : null;
		if (note === null || note.length > 2000) return fail(400, { error: true });
		await database().query(
			'INSERT INTO notes VALUES ($1, $2) ON CONFLICT (author) DO UPDATE SET body = excluded.body',
			[id, note]
		);
		return { saved: true };
	}
} satisfies Actions;
