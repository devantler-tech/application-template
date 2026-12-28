import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Request {
	FromEmailAddress: string;
	Destination: { ToAddresses: string[] };
	TenantName?: string;
	ConfigurationSetName?: string;
	FeedbackForwardingEmailAddress?: string;
	Content: { Raw: { Data: string } };
}

/** Stands in for Amazon SES in the tests. It keeps every message, or refuses them all. */
export async function startMailServer(port = 0) {
	const mails: (Omit<Request, 'Content'> & { content: string })[] = [];
	const state = { mails, refuse: false };
	const server = createServer((request, response) => {
		let body = '';
		request.on('data', (chunk: Buffer) => (body += chunk.toString()));
		request.on('end', () => {
			response.setHeader('content-type', 'application/json');
			if (state.refuse || request.method !== 'POST' || request.url !== '/v2/email/outbound-emails') {
				response.writeHead(403, { 'x-amzn-errortype': 'AccessDeniedException' });
				return response.end(JSON.stringify({ message: `Refused: ${body}` }));
			}
			const { Content, ...mail } = JSON.parse(body) as Request;
			mails.push({ ...mail, content: Buffer.from(Content.Raw.Data, 'base64').toString() });
			response.end(JSON.stringify({ MessageId: String(mails.length) }));
		});
	});
	await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
	return Object.assign(state, {
		port: (server.address() as AddressInfo).port,
		stop: () => new Promise<void>((resolve) => server.close(() => resolve()))
	});
}
