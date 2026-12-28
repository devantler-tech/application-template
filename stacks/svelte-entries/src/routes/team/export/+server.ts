import { registrationCsv } from '#lib/server/csv.js';
import { listEntries } from '#lib/server/store.js';
import { requireTeam } from '#lib/server/team-session.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	await requireTeam(cookies);
	return new Response(registrationCsv(await listEntries()), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="registrations.csv"'
		}
	});
};
