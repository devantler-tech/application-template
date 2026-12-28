import { CONTACT_FROM, CONTACT_TO, SMTP_HOST, SMTP_PASSWORD, SMTP_PORT, SMTP_USER } from '$app/env/private';
import { createTransport } from 'nodemailer';
import { siteName } from '#lib/site.js';

export interface Message {
	name: string;
	email: string;
	text: string;
}

export const longest: Record<keyof Message, number> = { name: 100, email: 254, text: 5000 };
// The most messages the site sends in an hour, whoever they come from, so that nobody can fill the mailbox.
export const hourlyLimit = 30;

const address = /^[^\s@<>()[\]\\,;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
// Anything but a visible character or a space, such as a line break that could start a new mail header.
const control = /\p{Cc}/u;
const anHour = 60 * 60 * 1000;
let sentAt: number[] = [];

/** The fields that can't be sent as they are. */
export function checkMessage(message: Message): (keyof Message)[] {
	const isRight: Record<keyof Message, boolean> = {
		name: !control.test(message.name),
		email: address.test(message.email),
		text: true
	};
	return (Object.keys(isRight) as (keyof Message)[]).filter(
		(field) => !isRight[field] || message[field] === '' || message[field].length > longest[field]
	);
}

/** Sends a checked message to the site's own mailbox, and says whether the mail server took it. Nothing is stored. */
export async function sendMessage({ name, email, text }: Message): Promise<boolean> {
	const now = Date.now();
	sentAt = sentAt.filter((time) => now - time < anHour);
	if (sentAt.length >= hourlyLimit) {
		console.error('Contact form: the hourly limit is reached');
		return false;
	}
	sentAt.push(now);
	const transport = createTransport({
		host: SMTP_HOST,
		port: Number(SMTP_PORT || 587),
		// Only a mail server on the same machine, as in the tests, may be used without encryption.
		requireTLS: SMTP_HOST !== '127.0.0.1',
		auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
		connectionTimeout: 10_000,
		greetingTimeout: 10_000,
		socketTimeout: 20_000
	});
	try {
		await transport.sendMail({
			from: { name: siteName, address: CONTACT_FROM },
			to: CONTACT_TO,
			replyTo: { name, address: email },
			subject: `Besked fra hjemmesiden: ${name}`,
			text: `${name}\n${email}\n\n${text}\n`
		});
		return true;
	} catch (reason) {
		// The code alone: the error itself can hold an address.
		console.error('Contact form: the message was not sent', (reason as { code?: string }).code ?? 'unknown');
		return false;
	} finally {
		transport.close();
	}
}
