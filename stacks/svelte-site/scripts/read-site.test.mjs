import assert from 'node:assert/strict';
import test from 'node:test';
import timers from 'node:timers/promises';
import { fixture } from './fixture.mjs';
import { reader } from './read-site.mjs';

test('refuses local names, private and special IPs, logins and other protocols before connecting', () => {
	for (const host of [
		'localhost', 'shop.localhost.', 'printer', 'office.local', '0', '127.1', '0x7f000001',
		'10.1.1.1', '172.31.0.2', '192.168.1.1', '100.64.0.1', '169.254.169.254', '224.0.0.1',
		'[::]', '[::1]', '[::ffff:127.0.0.1]', '[fc00::1]', '[fe80::2]', '[64:ff9b::a00:1]', '[2002:7f00:1::]'
	]) {
		assert.throws(() => reader(new URL(`http://${host}/`)), /not public/, host);
	}
	for (const url of ['file:///tmp/site', 'ftp://old.example/', 'https://user:pass@old.example/']) {
		assert.throws(() => reader(new URL(url)), /same website/);
	}
});

test('each redirect stays on the same origin and waits its turn, including a loop', async (t) => {
	const targets = ['http://127.0.0.1/', '//other.example/', 'https://old.example/', '//old.example:81/', '//user@old.example/'];
	let requests = 0;
	const start = await fixture(t, (req, res) => {
		requests++;
		if (req.url === '/end') return res.end('Done');
		res.writeHead(302, { location: targets.shift() ?? req.url }).end();
	});
	const read = reader(start);
	while (targets.length) await assert.rejects(read(start, 100), /same website/);
	targets.push('end');
	const { url, body } = await read(start, 100);
	assert.equal(url.pathname, '/end');
	assert.equal(body.toString(), 'Done');
	await assert.rejects(read(start, 100), /Too many redirects/);
	assert.deepEqual(timers.setTimeout.mock.calls.map(({ arguments: [delay] }) => delay), Array(requests - 1).fill(250));
});

test('the checked DNS answer goes to the socket once and a change on the next hop stops the read', async (t) => {
	const requests = [];
	const answers = [['93.184.216.34'], ['10.0.0.1'], ['93.184.216.34', '::1'], ['::ffff:169.254.169.254']];
	const start = await fixture(t, (req, res) => {
		requests.push(req.url);
		res.writeHead(301, { location: '/new' }).end();
	}, () => answers.shift());
	const read = reader(start);
	for (let i = 0; i < 3; i++) await assert.rejects(read(start, 100), /not public/);
	assert.deepEqual(requests, ['/']);
	assert.equal(answers.length, 0);
});

test('stops a large response without a declared length and a trickle before it ends', async (t) => {
	const timeout = AbortSignal.timeout;
	t.mock.method(AbortSignal, 'timeout', (ms) => {
		assert.equal(ms, 10_000);
		return timeout(400);
	});
	const start = await fixture(t, (req, res) => {
		if (req.url === '/silent') return;
		if (req.url === '/length') return res.writeHead(200, { 'content-length': 9999 }).flushHeaders();
		res.write('1234');
		const timer = setInterval(() => res.write('5'), 10);
		res.on('close', () => clearInterval(timer));
	});
	const read = reader(start);
	await assert.rejects(read(start, 4), /too large/);
	await assert.rejects(read(new URL('/length', start), 4), /too large/);
	await assert.rejects(read(start, 100), /aborted/);
	await assert.rejects(read(new URL('/silent', start), 100), /aborted/);
});
