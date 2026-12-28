import { error } from '@sveltejs/kit';
import { findPage, languages, sitePages } from '#lib/site.js';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () =>
	sitePages.flatMap(({ texts }) => languages.map((language) => ({ path: texts[language].path.slice(1, -1) })));

export const load: PageLoad = ({ url }) => findPage(url.pathname) ?? error(404, 'Not found');
