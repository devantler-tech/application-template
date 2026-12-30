import assert from 'node:assert/strict';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import timers from 'node:timers/promises';

// Check the actual address handed to the socket, then send only that request to the fixture.
export async function fixture(t, handler, answers = () => ['93.184.216.34']) {
	const server = http.createServer(handler);
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	t.after(() => server.close());
	const site = new URL('http://old.example/');
	t.mock.method(timers, 'setTimeout', async () => {});
	t.mock.method(dns, 'lookup', (host, options, done) => {
		assert.equal(host, site.hostname);
		assert.equal(options.all, true);
		process.nextTick(done, null, answers().map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));
	});
	t.mock.method(https, 'get', () => assert.fail('Unexpected HTTPS request'));
	const get = http.get;
	t.mock.method(http, 'get', (url, options, callback) => {
		assert.equal(url.origin, site.origin);
		assert.equal(options.agent, false);
		return get(url, {
			...options, port: server.address().port,
			lookup(host, hints, done) {
				options.lookup(host, hints, (error, result) => {
					if (error) return done(error);
					assert.equal(hints.all ? result[0].address : result, '93.184.216.34');
					if (hints.all) return done(null, [{ address: '127.0.0.1', family: 4 }]);
					done(null, '127.0.0.1', 4);
				});
			}
		}, callback);
	});
	return site;
}
