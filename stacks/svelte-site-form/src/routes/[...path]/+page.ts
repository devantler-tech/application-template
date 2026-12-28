import { error } from '@sveltejs/kit';
import { findPage, languages, sitePages } from '#lib/site.js';
import type { EntryGenerator, PageLoad } from './$types';

// The contact page answers a form, so it is the one page that isn't a finished file.
export const entries: EntryGenerator = () =>
	sitePages
		.filter(({ id }) => id !== 'contact')
		.flatMap(({ texts }) => languages.map((language) => ({ path: texts[language].path.slice(1, -1) })));

export const load: PageLoad = ({ url }) => findPage(url.pathname) ?? error(404, 'Not found');
