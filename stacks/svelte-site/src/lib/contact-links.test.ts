import { describe, expect, it } from 'vitest';
import { contactLinks } from './contact-links.ts';

describe('contact settings', () => {
	it('keeps both options off by default', () => {
		const { bookingHref, phoneHref } = contactLinks({ bookingUrl: '', phone: '' });
		expect(bookingHref).toBeUndefined();
		expect(phoneHref).toBeUndefined();
	});

	it('accepts a booking page without a phone number', () => {
		const bookingUrl = 'https://booking.example.org/visit?service=first#times';
		const { bookingHref, phoneHref } = contactLinks({ bookingUrl, phone: '' });
		expect(bookingHref).toBe(bookingUrl);
		expect(phoneHref).toBeUndefined();
	});

	it('normalizes a phone number without enabling bookings', () => {
		const { bookingHref, phoneHref } = contactLinks({ bookingUrl: '', phone: '+45 12 34 56 78' });
		expect(bookingHref).toBeUndefined();
		expect(phoneHref).toBe('tel:+4512345678');
	});

	it.each(['http://booking.example.org', '/book', 'https://'])('rejects the booking address %s', (bookingUrl) => {
		expect(() => contactLinks({ bookingUrl, phone: '' })).toThrow(/company\.bookingUrl/);
	});

	it.each(['not a number', '++4512345678', '+45 12 34 56 78;phone-context=example.org'])('rejects the phone number %s', (phone) => {
		expect(() => contactLinks({ bookingUrl: '', phone })).toThrow(/company\.phone/);
	});
});
