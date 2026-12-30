<script lang="ts">
	import type { Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const words = {
		da: { title: 'Priser', what: 'Reparation', price: 'Pris', note: 'Priserne er med moms og uden reservedele. De er eksempler ligesom butikken.' },
		en: { title: 'Prices', what: 'Repair', price: 'Price', note: 'Prices include VAT but not parts. They are examples, like the shop.' }
	};
	const prices = [
		{ da: 'Lille eftersyn: bremser, gear, kæde og lufttryk', en: 'Small service: brakes, gears, chain and tyre pressure', kroner: 350 },
		{ da: 'Stort eftersyn: også hjul, lejer og kabler', en: 'Full service: also wheels, bearings and cables', kroner: 750 },
		{ da: 'Lapning eller ny slange', en: 'Puncture repair or new inner tube', kroner: 150 },
		{ da: 'Nye bremseklodser, for eller bag', en: 'New brake pads, front or rear', kroner: 200 },
		{ da: 'Justering af gear', en: 'Gear adjustment', kroner: 175 }
	];
</script>

<h1>{words[language].title}</h1>
<table>
	<thead>
		<tr>
			<th scope="col">{words[language].what}</th>
			<th scope="col">{words[language].price}</th>
		</tr>
	</thead>
	<tbody>
		{#each prices as item (item.en)}
			<tr>
				<th scope="row">{item[language]}</th>
				<td>{language === 'da' ? `${item.kroner} kr.` : `DKK ${item.kroner}`}</td>
			</tr>
		{/each}
	</tbody>
</table>
<p>{words[language].note}</p>

<style>
	table {
		width: 100%;
		max-width: 42rem;
		border-collapse: collapse;
	}

	th, td {
		padding: 0.7rem 0;
		border-bottom: 1px solid var(--line);
		text-align: start;
	}

	tbody th { font-weight: inherit; }

	th:last-child, td {
		padding-left: 1.5rem;
		font-weight: 650;
		text-align: end;
		white-space: nowrap;
	}
</style>
