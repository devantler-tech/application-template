import { error, fail, redirect } from '@sveltejs/kit';
import { checkMessage, sendMessage } from '#lib/server/contact.js';
import { findPage } from '#lib/site.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ url, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { ...(findPage(url.pathname) ?? error(404, 'Not found')), sent: url.searchParams.has('sent') };
};

export const actions = {
	default: async ({ request, url }) => {
		const data = await request.formData();
		const field = (name: string) => String(data.get(name) ?? '').trim();
		const message = { name: field('name'), email: field('email'), text: field('text') };
		const wrong = checkMessage(message);
		if (wrong.length > 0) return fail(400, { message, wrong, failed: false });
		// Only a program fills in the field that people can't see. It is told that all went well.
		if (field('website') === '' && !(await sendMessage(message))) return fail(503, { message, wrong, failed: true });
		// A reload after this sends nothing again.
		redirect(303, `${url.pathname}?sent`);
	}
} satisfies Actions;
