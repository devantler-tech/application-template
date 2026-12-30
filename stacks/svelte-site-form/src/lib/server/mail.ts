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
	smtp?: { url: string; from: string };
}

export async function sendMail({ from, address, to, subject, text, replyTo, silent, smtp }: Mail) {
	if (smtp) {
		try {
			const transport = smtpTransport(smtp.url);
			const result = await transport.sendMail({ from: { name: from, address: smtp.from }, to, subject, text, replyTo });
			return result.accepted.length === 1 && result.rejected.length === 0;
		} catch {
			if (!silent) console.error('Mail delivery failed', 'SMTP');
			return false;
		}
	}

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

function smtpTransport(setting: string) {
	const endpoint = new URL(setting);
	const secure = endpoint.protocol === 'smtps:';
	if ((!secure && endpoint.protocol !== 'smtp:') || !endpoint.hostname || endpoint.port === '0' ||
		(endpoint.pathname && endpoint.pathname !== '/') || endpoint.search || endpoint.hash ||
		(!endpoint.username && endpoint.password)) {
		throw new Error('Invalid SMTP configuration');
	}
	const host = endpoint.hostname.startsWith('[') ? endpoint.hostname.slice(1, -1) : endpoint.hostname;
	const auth = endpoint.username ? { user: decodeURIComponent(endpoint.username), pass: decodeURIComponent(endpoint.password) } : undefined;
	// An unauthenticated relay on this machine can use SMTP without upgrading to TLS.
	const local = host === '127.0.0.1' || host === '::1';
	return createTransport({
		host, port: endpoint.port ? Number(endpoint.port) : (secure ? 465 : 587), secure, auth,
		requireTLS: !secure && (!local || auth !== undefined),
		connectionTimeout: 5000,
		greetingTimeout: 5000,
		socketTimeout: 10_000
	});
}
