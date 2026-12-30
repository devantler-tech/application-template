import { CONTACT_PROJECT } from '$app/env/private';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { createTransport } from 'nodemailer';

interface Mail {
	from: string;
	address?: string;
	to: string;
	subject: string;
	text: string;
	silent?: boolean;
	replyTo?: { name: string; address: string };
}

export async function sendMail({ from, address, to, subject, text, replyTo, silent }: Mail) {
	// It signs in with the token that the pod gets, so there is no password.
	const sesClient = new SESv2Client({
		maxAttempts: 1,
		requestHandler: { connectionTimeout: 5000, requestTimeout: 10_000, throwOnRequestTimeout: true }
	});
	const transport = createTransport({ SES: { sesClient, SendEmailCommand } });
	try {
		await transport.sendMail({
			from: { name: from, address: address ?? `${CONTACT_PROJECT}@send.devantler.tech` },
			to, subject, text, replyTo,
			// Amazon refuses a message without any of these.
			ses: {
				TenantName: CONTACT_PROJECT,
				ConfigurationSetName: `mail-sender-${CONTACT_PROJECT}`,
				FeedbackForwardingEmailAddress: 'postmaster@devantler.tech'
			}
		});
		return true;
	} catch (reason) {
		// The name alone: the error itself can hold the message and its addresses.
		const name = reason instanceof Error && /^[A-Za-z]{1,60}$/.test(reason.name) ? reason.name : 'Unknown error';
		if (!silent) console.error('Mail delivery failed', name);
		return false;
	} finally {
		sesClient.destroy();
	}
}
