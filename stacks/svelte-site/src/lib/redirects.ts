import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { findPage } from './site.ts';

export function oldAddresses(list = 'move/redirects.json'): { from: string; to: string }[] {
	if (!existsSync(list)) return [];
	const rows = JSON.parse(readFileSync(list, 'utf8'));
	if (!Array.isArray(rows)) throw new Error(`Expected a list in ${list}.`);
	const seen = new Set<string>();
	for (const { from, to } of rows) {
		// Literal request targets only. These also go into a quoted nginx string and a test request.
		if (typeof from !== 'string' || !/^\/(?!\/)[a-zA-Z0-9._~%/?&=+!()*,;:@'-]*$/.test(from) ||
			new URL(from, 'https://site.invalid').href !== 'https://site.invalid' + from) {
			throw new Error(`Check the old address in ${list}: ${from}`);
		}
		if (seen.has(from)) throw new Error(`${from} is listed twice.`);
		seen.add(from);
		if (typeof to !== 'string' || (to && !/^\/([a-z0-9-]+\/)*$/.test(to))) {
			throw new Error(`Choose a page on this site for ${from}.`);
		}
	}
	return rows;
}

if (import.meta.main) {
	// Leave unfinished rows for the browser checks. Never replace a page the site still serves.
	const ready = oldAddresses().filter(({ from, to }) => !findPage(from) && findPage(to));
	const rules = ready.map(({ from, to }) => `if ($request_uri = "${from}") { return 301 ${to}; }\n`);
	writeFileSync('.svelte-kit/redirects.conf', rules.join(''));
	const table = JSON.stringify(Object.fromEntries(ready.map(({ from, to }) => [from, to])));
	writeFileSync('.svelte-kit/redirects.json', table);
	if (existsSync('server.js')) writeFileSync('build/redirects.json', table);
}
