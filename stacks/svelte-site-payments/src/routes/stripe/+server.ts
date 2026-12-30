import { receivePayment } from '#lib/server/payments.js';
import type { RequestHandler } from './$types';

export const prerender = false;
export const POST: RequestHandler = async ({ request }) => {
	const body = Buffer.from(await request.arrayBuffer());
	const status = await receivePayment(body, request.headers.get('stripe-signature') ?? '');
	return new Response(null, { status, headers: { 'cache-control': 'no-store' } });
};
