import { once } from 'node:events';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { createInterface } from 'node:readline';

/** A loopback-only SMTP relay for tests, with no authentication or STARTTLS. */
export async function startSmtpServer(port = 0) {
	const mails: { from: string; to: string[]; content: string }[] = [];
	const state = { mails, refuse: false, attempts: 0 };
	const sockets = new Set<Socket>();
	const server = createServer((socket) => {
		let from = '';
		let to: string[] = [];
		let data: string[] | undefined;
		sockets.add(socket);
		socket.on('close', () => sockets.delete(socket));
		const input = createInterface({ input: socket, crlfDelay: Infinity });
		input.on('error', () => socket.destroy());
		socket.write('220 Loopback SMTP fixture\r\n');
		input.on('line', (line) => {
			if (data) {
				if (line !== '.') {
					data.push(line.startsWith('..') ? line.slice(1) : line);
					return;
				}
				state.attempts++;
				if (state.refuse) {
					// Check that the application does not log details returned by the relay.
					const details = [from, ...to, ...data.slice(-4)].join(' ').slice(0, 400);
					socket.write(`550 5.7.1 Refused ${details}\r\n`);
				} else {
					mails.push({ from, to, content: data.join('\r\n') });
					socket.write('250 2.0.0 Queued\r\n');
				}
				data = undefined;
				return;
			}
			const command = line.split(' ', 1)[0].toUpperCase();
			const address = line.match(/<([^>]*)>/)?.[1] ?? '';
			switch (command) {
				case 'EHLO':
				case 'HELO':
					socket.write('250 localhost\r\n');
					break;
				case 'MAIL':
					from = address;
					to = [];
					socket.write('250 2.1.0 Sender accepted\r\n');
					break;
				case 'RCPT':
					to.push(address);
					socket.write('250 2.1.5 Recipient accepted\r\n');
					break;
				case 'DATA':
					data = [];
					socket.write('354 End with a line containing only a dot\r\n');
					break;
				case 'QUIT':
					socket.end('221 2.0.0 Closing connection\r\n');
					break;
				default:
					socket.write('500 5.5.1 Unknown command\r\n');
			}
		});
	});
	await once(server.listen(port, '127.0.0.1'), 'listening');
	return Object.assign(state, {
		port: (server.address() as AddressInfo).port,
		stop: () => new Promise<void>((resolve) => {
			server.close(() => resolve());
			for (const socket of sockets) socket.destroy();
		})
	});
}
