import { sign } from 'node:crypto';

const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/siteverification https://www.googleapis.com/auth/webmasters';

// Only messages we wrote can reach the terminal. Even a JSON parse error can quote a secret.
export class Problem extends Error {}

export function check(ok, message) {
	if (!ok) throw new Problem(message);
}

export function isSupportedGooglePrivateKey(key) {
	return key.asymmetricKeyType === 'rsa' && key.asymmetricKeyDetails.modulusLength >= 2048;
}

export async function readReply(answer, limit) {
	const chunks = [];
	let size = 0;
	for await (const chunk of answer.body ?? []) {
		size += chunk.length;
		check(size <= limit, 'Svaret er for stort. / The reply is too large.');
		chunks.push(chunk);
	}
	return Buffer.concat(chunks).toString('utf8');
}

export async function googleAccessToken(account, deadline) {
	const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
	const iat = Math.floor(Date.now() / 1000);
	const claims = { iss: account.client_email, scope, aud: tokenEndpoint, iat, exp: iat + 3600 };
	const data = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode(claims);
	const assertion = data + '.' + sign('RSA-SHA256', Buffer.from(data), account.private_key).toString('base64url');
	const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion });
	const timeout = AbortSignal.timeout(10_000);
	const signal = deadline ? AbortSignal.any([deadline, timeout]) : timeout;
	const answer = await fetch(tokenEndpoint, { method: 'POST', body, redirect: 'error', signal });
	check(answer.status === 200, 'HTTP ' + answer.status);
	const token = JSON.parse(await readReply(answer, 64_000))?.access_token;
	check(typeof token === 'string' && token.trim().length > 0, 'Tjek login. / Check the login.');
	return token;
}
