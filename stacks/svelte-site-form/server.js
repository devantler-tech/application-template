// Serves the finished pages and the contact page with the same security headers. Nothing about a visitor is written down.
import { createServer } from 'node:http';
import redirects from './build/redirects.json' with { type: 'json' };
import { handler } from './build/handler.js';

const headers = {
	// SvelteKit replaces this for files with a fingerprint in their name, and for the contact page.
	'cache-control': 'no-cache',
	'content-security-policy':
		"default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
	'permissions-policy': 'camera=(), geolocation=(), microphone=()',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'strict-transport-security': 'max-age=31536000',
	'x-content-type-options': 'nosniff'
};

const server = createServer((request, response) => {
	for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
	const to = redirects[request.url];
	if (to) return response.writeHead(301, { location: to }).end();
	handler(request, response);
});

server.listen(Number(process.env.PORT ?? 3000));
process.on('SIGTERM', () => server.close());
