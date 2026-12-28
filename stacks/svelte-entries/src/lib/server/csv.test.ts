import { describe, expect, it } from 'vitest';
import { registrationCsv } from './csv';

describe('registration CSV', () => {
	it('preserves Danish text and quotes spreadsheet formula prefixes as text', () => {
		const csv = registrationCsv([
			{ name: '=2+2', email: 'demo@example.invalid', created_at: new Date('2026-01-02T03:04:05Z') },
			{ name: ' ＝2+2', email: 'wide@example.invalid', created_at: new Date('2026-01-02T03:04:05Z') },
			{ name: 'Søren "Åse", Ærø', email: 'other@example.invalid', created_at: new Date('2026-01-02T03:04:05Z') }
		]);
		expect(csv.startsWith('\uFEFFName,Email,Received\r\n')).toBe(true);
		expect(csv).toContain('"\'=2+2","demo@example.invalid"');
		expect(csv).toContain('"\' ＝2+2","wide@example.invalid"');
		expect(csv).toContain('"Søren ""Åse"", Ærø"');
	});
});
