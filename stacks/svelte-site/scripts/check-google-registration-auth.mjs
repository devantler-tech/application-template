#!/usr/bin/env node
import { createPrivateKey } from 'node:crypto';
import { check, googleAccessToken, Problem } from './google-registration-auth.mjs';

const serviceAccountEmail = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function readSharedAccount(value) {
	const message = 'Angiv en gyldig GOOGLE_SHARED_SERVICE_ACCOUNT. / Set a valid GOOGLE_SHARED_SERVICE_ACCOUNT.';
	check(value && value.length <= 16_384, message);
	let account;
	try {
		account = JSON.parse(value);
	} catch {
		throw new Problem(message);
	}
	const { client_email: email, private_key: pem } = account ?? {};
	check(typeof email === 'string' && email.length <= 254 && serviceAccountEmail.test(email), message);
	check(typeof pem === 'string', message);
	let key;
	try {
		key = createPrivateKey(pem);
	} catch {
		throw new Problem(message);
	}
	check(key.asymmetricKeyType === 'rsa' && key.asymmetricKeyDetails.modulusLength >= 2048, message);
	return { client_email: email, private_key: key };
}

try {
	check(process.argv.length === 2, 'Kør kommandoen uden argumenter. / Run this command without arguments.');
	await googleAccessToken(readSharedAccount(process.env.GOOGLE_SHARED_SERVICE_ACCOUNT));
	console.log('Google-login er bekræftet. / Google authentication succeeded.');
} catch (error) {
	console.error(error instanceof Problem ? error.message : 'Google-login mislykkedes. / Google authentication failed.');
	process.exitCode = 1;
}
