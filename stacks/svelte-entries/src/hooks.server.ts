import { building } from '$app/env';
import type { ServerInit } from '@sveltejs/kit/hooks';
import { setInterval } from 'node:timers';
import { migrate, purgeExpired } from '#lib/server/store.js';

const oneHour = 60 * 60 * 1000;

export const init: ServerInit = async () => {
	if (building) return;
	await migrate();
	await purgeExpired();
	setInterval(() => {
		void purgeExpired().catch(() => console.error('Registration retention cleanup failed'));
	}, oneHour).unref();
};
