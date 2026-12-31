import { building } from '$app/env';
import { REGISTRATIONS_EXPORT_FILE } from '$app/env/private';
import type { ServerInit } from '@sveltejs/kit/hooks';
import process from 'node:process';
import { setInterval } from 'node:timers';
import { exportRegistrations } from '#lib/server/export-file.js';
import { migrate, purgeExpired } from '#lib/server/store.js';

const oneHour = 60 * 60 * 1000;

export const init: ServerInit = async () => {
	if (building) return;
	await migrate();
	await purgeExpired();
	if (REGISTRATIONS_EXPORT_FILE) {
		console.log('Registrations written: ' + await exportRegistrations(REGISTRATIONS_EXPORT_FILE));
		process.exit(0);
	}
	setInterval(() => {
		void purgeExpired().catch(() => console.error('Registration retention cleanup failed'));
	}, oneHour).unref();
};
