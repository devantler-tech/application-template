<script lang="ts">
	import { company, pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
</script>

{#if language === 'da'}
	<h1>Kontakt</h1>
	<p>Skriv til <a href="mailto:{company.email}">{company.email}</a>. Pladsholder: Så hurtigt svarer I.</p>
	<p>I <a href={pages.privacy.da.path}>privatlivsteksten</a> står der, hvad vi gemmer, når du skriver.</p>
{:else}
	<h1>Contact</h1>
	<p>Write to <a href="mailto:{company.email}">{company.email}</a>. Placeholder: How soon you answer.</p>
	<p>The <a href={pages.privacy.en.path}>privacy page</a> says what we keep when you write.</p>
{/if}
