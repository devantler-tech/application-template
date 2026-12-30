import { describe, expect, it } from 'vitest';
import { comingDays, hours, hoursProblems, structuredHours, type Hours } from './hours.js';
import { byLanguage, languages } from './text.js';

const day = [{ start: '09:00', end: '17:00' }];
const shop: Hours = {
	week: [[{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:30' }], day, day, day, [{ start: '09:00', end: '24:00' }], [], []],
	days: [
		{ date: '2027-12-31', periods: [{ start: '09:00', end: '12:00' }], texts: byLanguage((language: string) => language === 'da' ? 'Nytårsaften' : 'New Year’s Eve') },
		{ date: '2027-12-24', periods: [], texts: byLanguage((language: string) => language === 'da' ? 'Juleaften' : 'Christmas Eve') }
	]
};

describe('opening hours', () => {
	it('are right in hours.json', () => {
		expect(hoursProblems(hours)).toEqual([]);
	});

	it('can be a whole week with other days, or not there at all', () => {
		expect(hoursProblems(shop)).toEqual([]);
		expect(hoursProblems({ week: [], days: [] })).toEqual([]);
	});

	it.each<[string, Hours, string]>([
		['a missing day', { ...shop, week: shop.week.slice(1) }, 'all seven days'],
		['other days without a week', { ...shop, week: [] }, 'the usual week first'],
		['a time that is not one', { ...shop, week: shop.week.with(0, [{ start: '9', end: '17:00' }]) }, 'day 1 of the week: write times such as 09:00'],
		['an end before its start', { ...shop, week: shop.week.with(1, [{ start: '17:00', end: '09:00' }]) }, 'day 2 of the week: 17:00 is not before 09:00'],
		['two periods that overlap', { ...shop, week: shop.week.with(6, [...day, { start: '16:00', end: '20:00' }]) }, 'day 7 of the week: the period from 16:00 overlaps'],
		['a date that does not exist', { ...shop, days: [{ ...shop.days[0], date: '2027-02-30' }] }, '2027-02-30: write a real date'],
		['a date twice', { ...shop, days: [shop.days[0], shop.days[0]] }, '2027-12-31: this date is there twice'],
		['a wrong time on another day', { ...shop, days: [{ ...shop.days[0], periods: [{ start: '09:00', end: '25:00' }] }] }, '2027-12-31: write times'],
		['another day without a reason', { ...shop, days: [{ ...shop.days[0], texts: { ...shop.days[0].texts, [languages[0]]: ' ' } }] }, `2027-12-31: say why in 1 to 60 characters (${languages[0]})`]
	])('are refused with %s', (_, wrong, problem) => {
		expect(hoursProblems(wrong)).toEqual([expect.stringContaining(problem)]);
	});

	it('leave out the other days that have passed', () => {
		const dates = (from: string) => comingDays(shop, from).map(({ date }) => date);
		expect(dates('2027-12-24')).toEqual(['2027-12-24', '2027-12-31']);
		expect(dates('2027-12-25')).toEqual(['2027-12-31']);
	});

	it('tell search engines the same', () => {
		const found = structuredHours(shop, '2027-12-24');
		expect(found.openingHoursSpecification).toHaveLength(6);
		expect(found.openingHoursSpecification[0]).toMatchObject({ dayOfWeek: 'Monday', opens: '09:00', closes: '12:00' });
		expect(found.openingHoursSpecification[5]).toMatchObject({ dayOfWeek: 'Friday', closes: '23:59' });
		expect(found.specialOpeningHoursSpecification).toMatchObject([
			{ validFrom: '2027-12-24', validThrough: '2027-12-24', opens: '00:00', closes: '00:00' },
			{ validFrom: '2027-12-31', opens: '09:00', closes: '12:00' }
		]);
	});
});
