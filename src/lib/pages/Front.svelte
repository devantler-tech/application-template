<script lang="ts">
	import { pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const words = {
		da: {
			title: 'Din cykel, klar igen',
			intro: 'Vi reparerer hverdagscykler, elcykler og ladcykler. Du får prisen, før vi går i gang.',
			action: 'Se priser',
			picture: 'Cykelhjul i et opretningsstativ foran en værktøjstavle.',
			steps: 'Sådan foregår det',
			list: ['Kom forbi med cyklen i åbningstiden.', 'Vi ser på den sammen, og du får en pris.', 'Du får besked, når den er klar.'],
			hours: 'Se åbningstiderne'
		},
		en: {
			title: 'Your bike, ready to ride again',
			intro: 'We repair everyday bikes, electric bikes and cargo bikes. You get the price before we start.',
			action: 'See prices',
			picture: 'Bicycle wheel in a truing stand in front of a tool board.',
			steps: 'How it works',
			list: ['Bring your bike in during opening hours.', 'We look at it together, and you get a price.', 'We tell you when it’s ready.'],
			hours: 'See the opening hours'
		}
	};
	let text = $derived(words[language]);
</script>

<div class="wide hero">
	<div>
		<h1>{text.title}</h1>
		<p>{text.intro}</p>
		<p><a class="action" href={pages.prices[language].path}>{text.action}</a></p>
	</div>
	<img src="/vaerksted.jpg" alt={text.picture} width="1200" height="798" fetchpriority="high" />
</div>
<h2>{text.steps}</h2>
<ol>
	{#each text.list as step (step)}<li>{step}</li>{/each}
</ol>
<p><a href={pages.contact[language].path}>{text.hours}</a></p>

<style>
	.hero {
		display: grid;
		align-items: center;
		background: var(--accent);
		color: #fff;
	}

	.hero > div { padding: 2rem 1.25rem; }
	h1 { margin-top: 0; }
	.hero p { font-size: 1.2rem; }

	.action {
		background: var(--signal);
		color: var(--text);
	}

	.action:focus-visible { outline-color: #fff; }

	img {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
		max-height: 22rem;
		object-fit: cover;
	}

	ol {
		display: grid;
		gap: 1rem 2rem;
		padding: 0;
		list-style: none;
		counter-reset: step;
	}

	li {
		padding-left: 3.25rem;
		position: relative;
		min-height: 2.5rem;
		counter-increment: step;
	}

	li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		width: 2.4rem;
		border-radius: 50%;
		background: var(--signal);
		font-weight: 700;
		line-height: 2.4rem;
		text-align: center;
	}

	@media (min-width: 46rem) {
		.hero { grid-template-columns: 1fr 1fr; }
		.hero > div { padding: 3rem; }
		img { max-height: none; }
		ol { grid-template-columns: repeat(3, 1fr); }
	}
</style>
