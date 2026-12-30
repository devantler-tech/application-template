import { expect, it } from 'vitest';
import { emailAddress, secureOrigin } from './settings.js';

it('requires a fixed HTTPS origin outside local development', () => {
	expect(secureOrigin('http://127.0.0.1:5173')).toBe(false);
	expect(secureOrigin('https://app.example.invalid')).toBe(true);
	for (const url of ['http://app.example.invalid', 'http://localhost.example.invalid', 'https://app.example.invalid/a']) {
		expect(() => secureOrigin(url)).toThrow();
	}
});

it('counts one mailbox and refuses extra recipients and mail headers', () => {
	expect(emailAddress(' Maja.Test+demo@Example.invalid ')).toBe('maja.test+demo@example.invalid');
	for (const value of ['not-mail', 'a@example.invalid,b@example.invalid', 'a@example.invalid\r\nBcc: b@example.invalid']) {
		expect(emailAddress(value)).toBe('');
	}
});
