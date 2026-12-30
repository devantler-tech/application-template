import { createTransport, type SendMailOptions } from 'nodemailer';

export async function sendViaSMTP(message: SendMailOptions, setting: string, silent: boolean): Promise<boolean> {
	try {
		const transport = smtpTransport(setting);
		const result = await transport.sendMail(message);
		return result.accepted.length === 1 && result.rejected.length === 0;
	} catch {
		if (!silent) console.error('Mail delivery failed', 'SMTP');
		return false;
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
