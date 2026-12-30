<script lang="ts">
	import { pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
</script>

<div class="opening">
	<div>
		{#if language === 'da'}
			<h1>Din cykel, klar igen</h1>
			<p>Vi reparerer hverdagscykler, elcykler og ladcykler. Du får prisen, før vi går i gang.</p>
			<p><a class="action" href={pages.prices.da.path}>Se priser</a></p>
		{:else}
			<h1>Your bike, ready to ride again</h1>
			<p>We repair everyday bikes, electric bikes and cargo bikes. You get the price before we start.</p>
			<p><a class="action" href={pages.prices.en.path}>See prices</a></p>
		{/if}
	</div>
	<img src="/vaerksted.webp" alt={language === 'da' ? 'Cykelhjul i et opretningsstativ foran en værktøjstavle.' : 'Bicycle wheel in a truing stand in front of a tool board.'} />
</div>
{#if language === 'da'}
	<h2>Sådan foregår det</h2>
	<ol>
		<li>Kom forbi med cyklen i åbningstiden.</li>
		<li>Vi ser på den sammen, og du får en pris.</li>
		<li>Du får besked, når den er klar.</li>
	</ol>
{:else}
	<h2>How it works</h2>
	<ol>
		<li>Bring your bike in during opening hours.</li>
		<li>We look at it together, and you get a price.</li>
		<li>We tell you when it's ready.</li>
	</ol>
{/if}

<style>
	.opening {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: 1rem 2.5rem;
		align-items: center;
		margin-block: 2rem;
	}

	img {
		width: 100%;
		aspect-ratio: 3 / 2;
		border-radius: 0.3rem;
		object-fit: cover;
	}

	ol { padding-left: 1.4rem; }
	li { padding: 0.25rem 0 0.25rem 0.4rem; }

	li::marker {
		color: var(--accent);
		font-weight: 700;
	}
</style>
