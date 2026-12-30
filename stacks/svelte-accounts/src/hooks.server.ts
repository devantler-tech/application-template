import { building } from '$app/env';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { initialise, language } from '#lib/server/auth.js';
import { database } from '#lib/server/database.js';
import { setInterval } from 'node:timers';

export const init: ServerInit = async () => {
	if (building) return;
	try {
		await initialise();
	} catch {
		throw new Error('Check the account settings and database connection in docs/ACCOUNTS.md.');
	}
	setInterval(() => {
		void database().query(`
			DELETE FROM attempts WHERE until <= now();
			DELETE FROM verification WHERE "expiresAt" <= now();
			DELETE FROM session WHERE "expiresAt" <= now();
		`).catch(() => console.error('Account cleanup failed'));
	}, 3600_000).unref();
};

export const handle: Handle = ({ event, resolve }) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'same-origin' });
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('<html lang="en">', `<html lang="${language(event.url)}">`)
	});
};

export const handleError: HandleServerError = () => {
	console.error('Account request failed');
};
