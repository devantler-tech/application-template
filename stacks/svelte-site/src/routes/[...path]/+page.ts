import { error } from '@sveltejs/kit';
import { findPage, languages, pageIds, pages } from '#lib/site.js';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () =>
	pageIds.flatMap((id) => languages.map((language) => ({ path: pages[id][language].path.slice(1, -1) })));

export const load: PageLoad = ({ url }) => findPage(url.pathname) ?? error(404, 'Not found');
