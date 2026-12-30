import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { oldAddresses } from './redirects.js';

const folder = mkdtempSync(join(tmpdir(), 'addresses-'));
const file = join(folder, 'redirects.json');
afterAll(() => rmSync(folder, { recursive: true }));

it('needs no list for a new site and keeps unfinished rows for the browser checks', () => {
	expect(oldAddresses(join(folder, 'absent.json'))).toEqual([]);
	const rows = [{ from: '/f%C3%B8r(2).html?a=1&b=2', to: '' }];
	writeFileSync(file, JSON.stringify(rows));
	expect(oldAddresses(file)).toEqual(rows);
	writeFileSync(file, JSON.stringify([...rows, ...rows]));
	expect(() => oldAddresses(file)).toThrow('listed twice');
});

it('keeps outside addresses and server instructions out of both servers and the browser tests', () => {
	for (const address of ['//elsewhere.test/', '/\\elsewhere.test/', '/%2e%2e/path', '/$host', '/a" ) { return 200; }', '/a\r\nX: yes']) {
		for (const row of [{ from: address, to: '/' }, { from: '/old', to: address }]) {
			writeFileSync(file, JSON.stringify([row]));
			expect(() => oldAddresses(file)).toThrow();
		}
	}
});
