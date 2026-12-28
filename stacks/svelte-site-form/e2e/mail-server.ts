import { SMTPServer } from 'smtp-server';

/** A mail server for the tests. It keeps every message, or refuses them all. */
export function startMailServer(port = 0) {
	const mails: { from: string; to: string[]; content: string }[] = [];
	const state = { mails, refuse: false };
	const server = new SMTPServer({
		authOptional: true,
		disabledCommands: ['STARTTLS'],
		onData(stream, session, done) {
			let content = '';
			stream.on('data', (chunk: Buffer) => (content += chunk.toString()));
			stream.on('end', () => {
				if (state.refuse) return done(new Error('refused'));
				const { mailFrom, rcptTo } = session.envelope;
				mails.push({ from: mailFrom ? mailFrom.address : '', to: rcptTo.map(({ address }) => address), content });
				done();
			});
		}
	});
	return new Promise<typeof state & { port: number; stop: () => Promise<void> }>((resolve) =>
		server.listen(port, '127.0.0.1', () =>
			resolve(
				Object.assign(state, {
					port: (server.server.address() as { port: number }).port,
					stop: () => new Promise<void>((stopped) => server.close(stopped))
				})
			)
		)
	);
}
