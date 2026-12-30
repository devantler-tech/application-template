import type { Handle } from '@sveltejs/kit/hooks';
import { findPage } from '#lib/site.js';

export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', findPage(event.url.pathname)?.language ?? 'da')
	});
