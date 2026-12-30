import { fail, type RequestEvent } from '@sveltejs/kit';
import { requireOwner } from '#lib/server/auth.js';
import { database, transaction } from '#lib/server/database.js';
import type { Actions, PageServerLoad } from './$types';

type Account = { id: string; email: string; name: string; closed: boolean };

export const load: PageServerLoad = async (event) => {
	const id = await requireOwner(event);
	const { rows } = await database().query<Account>('SELECT id, email, name, closed FROM "user" ORDER BY email');
	return { id, users: rows };
};

async function revoke(event: RequestEvent, close: boolean) {
	const owner = await requireOwner(event);
	const data = await event.request.formData();
	const id = data.get('id');
	if (typeof id !== 'string' || id === owner || (close && data.get('confirm') !== 'yes')) {
		return fail(400, { error: true });
	}
	await transaction(async (client) => {
		if (close) await client.query('UPDATE "user" SET closed = true WHERE id = $1', [id]);
		await client.query('DELETE FROM session WHERE "userId" = $1', [id]);
	});
	return { saved: true };
}

export const actions = {
	revoke: (event) => revoke(event, false),
	close: (event) => revoke(event, true)
} satisfies Actions;
