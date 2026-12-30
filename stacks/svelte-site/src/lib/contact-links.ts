export function contactLinks({ bookingUrl, phone }: { bookingUrl: string; phone: string }) {
	if (bookingUrl && (!/^https:\/\/[^/?#]/i.test(bookingUrl) || /[\s\\]/.test(bookingUrl) || !URL.canParse(bookingUrl))) {
		throw new Error('Check company.bookingUrl in src/lib/site.ts. Use a complete https:// booking page address.');
	}

	const dial = phone.replace(/[\s().-]/g, '');
	if (phone && !/^(?:\+[1-9]\d{2,14}|\d{3,15})$/.test(dial)) {
		throw new Error('Check company.phone in src/lib/site.ts. Use 3 to 15 digits, with an optional country code such as +45 12 34 56 78.');
	}

	return {
		bookingHref: bookingUrl || undefined,
		phoneHref: dial ? `tel:${dial}` : undefined
	};
}
