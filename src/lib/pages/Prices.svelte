<script lang="ts">
	import { pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const words = {
		da: {
			title: 'Priser',
			repair: 'Reparation',
			price: 'Pris',
			note: 'Priserne er med moms og uden reservedele. De er eksempler ligesom butikken.',
			hours: 'Se åbningstiderne'
		},
		en: {
			title: 'Prices',
			repair: 'Repair',
			price: 'Price',
			note: 'Prices include VAT but not parts. They are examples, like the shop.',
			hours: 'See the opening hours'
		}
	};
	const repairs = [
		{ kroner: 350, da: 'Lille eftersyn: bremser, gear, kæde og lufttryk', en: 'Small service: brakes, gears, chain and tyre pressure' },
		{ kroner: 750, da: 'Stort eftersyn: også hjul, lejer og kabler', en: 'Full service: also wheels, bearings and cables' },
		{ kroner: 150, da: 'Lapning eller ny slange', en: 'Puncture repair or new inner tube' },
		{ kroner: 200, da: 'Nye bremseklodser, for eller bag', en: 'New brake pads, front or rear' },
		{ kroner: 175, da: 'Justering af gear', en: 'Gear adjustment' }
	];
	const amount = (kroner: number) => (language === 'da' ? `${kroner} kr.` : `DKK ${kroner}`);
	let text = $derived(words[language]);
</script>

<h1>{text.title}</h1>
<table>
	<thead>
		<tr><th scope="col">{text.repair}</th><th scope="col">{text.price}</th></tr>
	</thead>
	<tbody>
		{#each repairs as repair (repair.da)}
			<tr>
				<th scope="row">{repair[language]}</th>
				<td>{amount(repair.kroner)}</td>
			</tr>
		{/each}
	</tbody>
</table>
<p>{text.note}</p>
<p><a class="action" href={pages.contact[language].path}>{text.hours}</a></p>

<style>
	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 0.9rem 0;
		border-bottom: 1px solid var(--line);
		text-align: start;
		vertical-align: baseline;
	}

	thead th { color: var(--muted); }
	tbody th { font-weight: inherit; }

	th:last-child,
	td {
		padding-left: 1.5rem;
		text-align: end;
		white-space: nowrap;
	}

	td {
		font-size: 1.2rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
</style>
