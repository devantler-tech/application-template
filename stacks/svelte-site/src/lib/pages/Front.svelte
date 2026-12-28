<script lang="ts">
	import { pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
</script>

{#if language === 'da'}
	<h1>Pladsholder: Det får kunden hos jer</h1>
	<p>Pladsholder: Skriv, hvem I hjælper, og hvad der bliver lettere for dem.</p>
	<p><a class="action" href={pages.contact.da.path}>Skriv til os</a></p>
	<h2>Sådan foregår det</h2>
	<ol>
		<li>Pladsholder: Det første, der sker.</li>
		<li>Pladsholder: Det næste.</li>
		<li>Pladsholder: Sådan slutter det.</li>
	</ol>
{:else}
	<h1>Placeholder: What a customer gets from you</h1>
	<p>Placeholder: Say who you help, and what becomes easier for them.</p>
	<p><a class="action" href={pages.contact.en.path}>Write to us</a></p>
	<h2>How it works</h2>
	<ol>
		<li>Placeholder: What happens first.</li>
		<li>Placeholder: What happens next.</li>
		<li>Placeholder: How it ends.</li>
	</ol>
{/if}
