<script lang="ts">
	import { comingDays, hours, structuredHours, today, type Period } from '#lib/hours.js';
	import type { Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const words = {
		da: { title: 'Åbningstider', closed: 'Lukket', other: 'Særlige åbningstider', locale: 'da-DK' },
		en: { title: 'Opening hours', closed: 'Closed', other: 'Special opening hours', locale: 'en-GB' }
	};
	const from = today();
	const days = comingDays(hours, from);
	// 5 January 2026 is a Monday.
	const weekday = (day: number) =>
		new Date(Date.UTC(2026, 0, 5 + day)).toLocaleDateString(words[language].locale, { weekday: 'long', timeZone: 'UTC' });
	const fullDate = (date: string) =>
		new Date(date).toLocaleDateString(words[language].locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	const written = (periods: Period[]) => periods.map(({ start, end }) => `${start}–${end}`).join(', ') || words[language].closed;
	// A text in a script tag may not hold these two characters as they are.
	const structured = JSON.stringify(structuredHours(hours, from)).replaceAll('&', '\\u0026').replaceAll('<', '\\u003c');
</script>

<svelte:head>
	<svelte:element this={'script'} type="application/ld+json">{structured}</svelte:element>
</svelte:head>

<h2>{words[language].title}</h2>
<table>
	<tbody>
		{#each hours.week as periods, day (day)}
			<tr>
				<th scope="row">{weekday(day)}</th>
				<td>{written(periods)}</td>
			</tr>
		{/each}
	</tbody>
</table>
{#if days.length > 0}
	<h3>{words[language].other}</h3>
	<ul>
		{#each days as { date, periods, texts } (date)}
			<li><time datetime={date}>{fullDate(date)}</time>: {written(periods)} ({texts[language]})</li>
		{/each}
	</ul>
{/if}

<style>
	table { border-collapse: collapse; }

	th {
		padding: 0.2rem 2rem 0.2rem 0;
		font-weight: inherit;
		text-align: start;
	}

	th::first-letter { text-transform: uppercase; }

	td { font-variant-numeric: tabular-nums; }
</style>
