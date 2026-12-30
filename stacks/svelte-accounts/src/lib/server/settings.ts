export function emailAddress(value: FormDataEntryValue | null) {
	if (typeof value !== 'string') return '';
	const email = value.trim().toLowerCase();
	return email.length <= 254 && /^[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email)
		? email : '';
}

export function secureOrigin(origin: string) {
	const url = new URL(origin);
	if (url.origin === origin) {
		if (url.protocol === 'https:') return true;
		if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return false;
	}
	throw new Error('Set ORIGIN to the HTTPS origin of the app. Use HTTP only on this computer.');
}
