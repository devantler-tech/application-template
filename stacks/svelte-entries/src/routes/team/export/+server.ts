import { registrationCsv } from '$lib/server/csv';
import { listEntries } from '$lib/server/store';
import { requireTeam } from '$lib/server/team-session';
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
