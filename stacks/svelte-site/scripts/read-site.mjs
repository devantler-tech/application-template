import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import timers from 'node:timers/promises';

// Only global IPv6 unicast. This also keeps out mapped IPv4 and translation prefixes.
const globalIPv6 = new BlockList();
globalIPv6.addCIDR('2000::/3');
const reserved = new BlockList();
reserved.addCIDRs([
	...BlockList.PRIVATE_RANGES, '0.0.0.0/8', '100.64.0.0/10', '168.63.129.16/32',
	'192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '198.18.0.0/15',
	'198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3',
	'2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20'
]);

function isPublic(address) {
	if (isIP(address) === 4) return !reserved.check(address);
	return globalIPv6.check(address, 'ipv6') && !reserved.check(address, 'ipv6');
}

// This is the socket's lookup. Nothing resolves the name again between checking and connecting.
function lookup(host, options, done) {
	dns.lookup(host, { all: true }, (error, answers) => {
		if (error) return done(error);
		if (!answers.length || answers.some(({ address }) => !isPublic(address))) return done(new Error('The address is not public.'));
		if (options.all) return done(null, answers);
		done(null, answers[0].address, answers[0].family);
	});
}

function check(url, origin) {
	if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || url.username || url.password) {
		throw new Error('Use an address on the same website, without a login.');
	}
	// Node skips lookup for literal addresses.
	const host = url.hostname.replace(/^\[|\]$|\.$/g, '');
	if (isIP(host) ? !isPublic(host) : !host.includes('.') || /(^|\.)(localhost|local|internal|home\.arpa)$/.test(host)) {
		throw new Error('The address is not public.');
	}
}

export function reader(start) {
	const { origin } = start;
	check(start, origin);
	let first = true;
	return async (url, maxBytes, visited) => {
		for (let hop = 0; hop <= 5; hop++) {
			check(url, origin);
			// Keep every local alias, but fetch a page listed under several names only once.
			const address = url.pathname + url.search;
			if (visited?.has(address)) return;
			visited?.add(address);
			if (!first) await timers.setTimeout(250);
			first = false;
			const client = url.protocol === 'https:' ? https : http;
			const response = await new Promise((resolve, reject) => {
				client.get(url, { agent: false, lookup, signal: AbortSignal.timeout(10_000) }, resolve)
					.on('error', reject)
					.on('upgrade', (_, socket) => {
						socket.destroy();
						reject(new Error('The server tried to change protocol.'));
					});
			});
			try {
				const { statusCode, headers } = response;
				if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
					url = new URL(headers.location, url);
					continue;
				}
				if (statusCode !== 200) throw new Error(`The website answered ${statusCode}.`);
				if (headers['content-encoding'] && headers['content-encoding'] !== 'identity') throw new Error('Expected an uncompressed answer.');
				const chunks = [];
				if (Number(headers['content-length']) > maxBytes) throw new Error('The answer is too large.');
				let size = 0;
				for await (const chunk of response) {
					size += chunk.length;
					if (size > maxBytes) throw new Error('The answer is too large.');
					chunks.push(chunk);
				}
				const header = headers['content-type'] ?? '';
				const type = header.split(';')[0].trim().toLowerCase();
				return { url, body: Buffer.concat(chunks), type, charset: /charset\s*=\s*["']?([\w-]+)/i.exec(header)?.[1] };
			} finally {
				response.destroy();
			}
		}
		throw new Error('Too many redirects.');
	};
}
