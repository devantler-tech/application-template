import { resolve } from '$app/paths';
import { fail, redirect } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { insertEntry } from '#lib/server/store.js';
import type { Actions, PageServerLoad } from './$types';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const address = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const load: PageServerLoad = ({ url, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { submission: randomUUID(), sent: url.searchParams.get('sent') === '1' };
};

function field(data: FormData, key: string) {
	const value = data.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

export const actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const name = field(data, 'name');
		const email = field(data, 'email');
		const submission = field(data, 'submission');
		const errors = {
			name: !name || name.length > 120 ? 'Enter a name of 1–120 characters.' : '',
			email: email.length > 254 || !address.test(email) ? 'Enter a valid email address.' : ''
		};
		if (!uuid.test(submission)) {
			return fail(400, { message: 'Please reload the form and try again.', errors, values: { name, email } });
		}
		if (errors.name || errors.email) {
			return fail(400, { message: 'Check the marked fields.', errors, values: { name, email } });
		}
		await insertEntry(submission, name, email);
		redirect(303, resolve('/') + '?sent=1');
	}
} satisfies Actions;
