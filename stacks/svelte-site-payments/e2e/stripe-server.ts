import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';

export const checkout = 'http://127.0.0.1:4242/checkout';
const path = '/v1/checkout/sessions';

/** Stripe keeps the Checkout fields and the owner's notification mark across site restarts. */
export async function startStripeServer() {
	const sessions: { id: string; fields: URLSearchParams; notified?: boolean }[] = [];
	const state = { sessions, refuseRead: false, refuseUpdate: false, reads: 0, updates: 0 };
	const server = createServer(async (request, response) => {
		// Each test owns a fresh server. Do not reuse a connection after that test ends.
		response.setHeader('connection', 'close');
		if (request.method === 'GET' && request.url === '/checkout') {
			response.setHeader('content-type', 'text/html');
			return response.end('<h1>Checkout</h1>');
		}
		if (request.headers.authorization !== 'Bearer rk_test_local' || request.headers['stripe-version'] !== '2026-12-16.endive') {
			return response.writeHead(400).end();
		}
		response.setHeader('content-type', 'application/json');
		if (request.method === 'POST' && request.url === path) {
			const id = 'cs_test_' + randomBytes(8).toString('hex');
			sessions.push({ id, fields: new URLSearchParams(await text(request)) });
			return response.end(JSON.stringify({ id, url: checkout }));
		}
		const session = sessions.find(({ id }) => request.url === `${path}/${id}`);
		if (!session) return response.writeHead(404).end();
		if (request.method === 'GET') {
			state.reads++;
			if (state.refuseRead) return response.writeHead(503).end();
		} else if (request.method === 'POST') {
			state.updates++;
			const update = new URLSearchParams(await text(request));
			if (state.refuseUpdate) return response.writeHead(503).end();
			if (update.size !== 1 || update.get('metadata[owner_notified]') !== 'yes') return response.writeHead(400).end();
			session.notified = true;
		} else return response.writeHead(405).end();
		const { id, fields, notified } = session;
		response.end(JSON.stringify({
			id, object: 'checkout.session', status: 'complete', payment_status: 'paid', livemode: false, mode: fields.get('mode'),
			currency: fields.get('line_items[0][price_data][currency]'),
			amount_total: Number(fields.get('line_items[0][price_data][unit_amount]')),
			metadata: {
				site: fields.get('metadata[site]'), product: fields.get('metadata[product]'),
				owner_notified: notified ? 'yes' : undefined
			}
		}));
	});
	await new Promise<void>((resolve) => server.listen(4242, '127.0.0.1', resolve));
	return Object.assign(state, { stop: () => new Promise<void>((resolve) => server.close(() => resolve())) });
}
