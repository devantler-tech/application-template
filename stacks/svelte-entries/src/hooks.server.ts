import { building } from '$app/environment';
import type { ServerInit } from '@sveltejs/kit';
import { setInterval } from 'node:timers';
import { migrate, purgeExpired } from '$lib/server/store';

const oneHour = 60 * 60 * 1000;

export const init: ServerInit = async () => {
	if (building) return;
	await migrate();
	await purgeExpired();
	setInterval(() => {
		void purgeExpired().catch(() => console.error('Registration retention cleanup failed'));
	}, oneHour).unref();
};
