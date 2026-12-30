import { CONTACT_PROJECT, CONTACT_TO } from '$app/env/private';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { createTransport } from 'nodemailer';
import { siteName } from '#lib/site.js';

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

/** Sends a checked message to the site's own mailbox, and says whether Amazon took it. Nothing is stored. */
export async function sendMessage({ name, email, text }: Message): Promise<boolean> {
	const now = Date.now();
	sentAt = sentAt.filter((time) => now - time < anHour);
	if (sentAt.length >= hourlyLimit) {
		console.error('Contact form: the hourly limit is reached');
		return false;
	}
	sentAt.push(now);
	return sendMail(`Besked fra hjemmesiden: ${name}`, `${name}\n${email}\n\n${text}\n`, { name, address: email });
}

/** Only the site's declared mailbox can receive mail. Keep visitor data out of error reports. */
export async function sendMail(subject: string, text: string, replyTo?: { name: string; address: string }): Promise<boolean> {
	// It signs in with the token that the pod gets, so there is no password.
	const sesClient = new SESv2Client({
		maxAttempts: 1,
		requestHandler: { connectionTimeout: 5000, requestTimeout: 10_000, throwOnRequestTimeout: true }
	});
	const transport = createTransport({ SES: { sesClient, SendEmailCommand } });
	try {
		await transport.sendMail({
			from: { name: siteName, address: `${CONTACT_PROJECT}@send.devantler.tech` },
			to: CONTACT_TO,
			replyTo,
			subject,
			text,
			// Amazon refuses a message without any of these.
			ses: {
				TenantName: CONTACT_PROJECT,
				ConfigurationSetName: `mail-sender-${CONTACT_PROJECT}`,
				FeedbackForwardingEmailAddress: 'postmaster@devantler.tech'
			}
		});
		return true;
	} catch (reason) {
		// The name alone: the error itself can hold an address.
		if (replyTo) console.error('Contact form: the message was not sent', (reason as Error).name);
		return false;
	} finally {
		sesClient.destroy();
	}
}
