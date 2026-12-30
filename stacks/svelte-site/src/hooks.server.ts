import type { Handle } from '@sveltejs/kit/hooks';
import { hours, hoursProblems } from '#lib/hours.js';
import { findPage, languages } from '#lib/site.js';

const problems = hoursProblems(hours);
if (problems.length) throw new Error(`Contact page, opening hours: ${problems.join(', ')}`);

export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', findPage(event.url.pathname)?.language ?? languages[0])
	});
