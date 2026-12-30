import { CONTACT_TO, SMTP_FROM, SMTP_URL } from '$app/env/private';
import { languages, pages, siteName } from '#lib/site.js';

export interface Message {
	name: string;
	email: string;
	text: string;
}

export const longest: Record<keyof Message, number> = { name: 100, email: 254, text: 5000 };
// The most messages the contact form sends per hour, whoever writes them.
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

/** Sends a checked message to the site's own mailbox, and says whether its mail service took it. Nothing is stored. */
export async function sendMessage({ name, email, text }: Message): Promise<boolean> {
	const now = Date.now();
	sentAt = sentAt.filter((time) => now - time < anHour);
	if (sentAt.length >= hourlyLimit) {
		console.error('Contact form: the hourly limit is reached');
		return false;
	}
	sentAt.push(now);
	return sendMail(`${pages.contact[languages[0]].subject}: ${name}`, `${name}\n${email}\n\n${text}\n`, { name, address: email });
}

/** Only the site's declared mailbox can receive mail. Keep visitor data out of error reports. */
export async function sendMail(subject: string, text: string, replyTo?: { name: string; address: string }): Promise<boolean> {
	const message = { to: CONTACT_TO, subject, text, replyTo };
	// Opening the contact page needs no mail libraries.
	if (SMTP_URL) {
		if (!address.test(SMTP_FROM) || !address.test(CONTACT_TO)) {
			if (replyTo) console.error('Mail delivery failed', 'Invalid SMTP mailbox');
			return false;
		}
		const { sendViaSMTP } = await import('./smtp.js');
		return sendViaSMTP({ ...message, from: { name: siteName, address: SMTP_FROM } }, SMTP_URL, !replyTo);
	}
	const { sendMail: deliver } = await import('./mail.js');
	return deliver({ ...message, from: siteName, silent: !replyTo });
}
