import data from './hours.json' with { type: 'json' };
import { absolute, company, languages, shareImage, siteName, type Language } from './site.js';

/** Times such as 09:00. An end can also be 24:00. */
export interface Period {
	start: string;
	end: string;
}

/** A day with other hours than usual, or closed when it has no periods. The text says why. */
export interface OtherDay {
	date: string;
	periods: Period[];
	texts: Record<Language, string>;
}

export interface Hours {
	/** Monday to Sunday, or empty for a site without opening hours. A day without periods is closed. */
	week: Period[][];
	days: OtherDay[];
}

// The tests check the file itself, so it only needs the languages the site is published in.
export const hours = data as unknown as Hours;

/** Today's date in Denmark, such as 2027-01-05. */
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });

/** The other days that have not passed, with the next one first. */
export const comingDays = ({ days }: Hours, from: string) =>
	days.filter(({ date }) => date >= from).toSorted((one, other) => one.date.localeCompare(other.date));

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

function periodProblems(name: string, periods: Period[]) {
	const problems: string[] = [];
	periods.forEach(({ start, end }, index) => {
		if (!clock.test(start) || !(clock.test(end) || end === '24:00')) problems.push(`${name}: write times such as 09:00`);
		else if (start >= end) problems.push(`${name}: ${start} is not before ${end}`);
		else if (index > 0 && start < periods[index - 1].end) problems.push(`${name}: the period from ${start} overlaps the one before it`);
	});
	return problems;
}

const isDate = (date: string) => !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

/** What is wrong with the hours, in words for the person who wrote them. */
export function hoursProblems({ week, days }: Hours): string[] {
	const problems: string[] = [];
	if (week.length !== 0 && week.length !== 7) problems.push('week: list all seven days, Monday first');
	if (week.length === 0 && days.length > 0) problems.push('days: write the usual week first');
	week.forEach((periods, day) => problems.push(...periodProblems(`day ${day + 1} of the week`, periods)));
	const seen = new Set<string>();
	for (const { date, periods, texts } of days) {
		if (!isDate(date)) problems.push(`${date}: write a real date such as 2027-12-24`);
		if (seen.has(date)) problems.push(`${date}: this date is there twice`);
		seen.add(date);
		problems.push(...periodProblems(date, periods));
		for (const language of languages) {
			if (!texts[language]?.trim() || texts[language].length > 60) problems.push(`${date}: say why in 1 to 60 characters (${language})`);
		}
	}
	return problems;
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Search engines read 23:59 as open until midnight, and 00:00 to 00:00 as closed all day.
const times = ({ start, end }: Period) => ({ '@type': 'OpeningHoursSpecification', opens: start, closes: end === '24:00' ? '23:59' : end });
const closed: Period = { start: '00:00', end: '00:00' };

/** The hours as search engines read them. */
export const structuredHours = (all: Hours, from: string) => ({
	'@context': 'https://schema.org',
	'@type': 'LocalBusiness',
	name: siteName,
	url: absolute('/'),
	image: absolute(shareImage),
	email: company.email,
	address: company.address,
	openingHoursSpecification: all.week.flatMap((periods, day) => periods.map((period) => ({ ...times(period), dayOfWeek: weekdays[day] }))),
	specialOpeningHoursSpecification: comingDays(all, from).flatMap(({ date, periods }) =>
		(periods.length > 0 ? periods : [closed]).map((period) => ({ ...times(period), validFrom: date, validThrough: date }))
	)
});
