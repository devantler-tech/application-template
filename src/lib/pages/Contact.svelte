<script lang="ts">
	import { company, pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const subjects = { da: 'Hjemmeside som Eksempelby Cykler', en: 'Website like Eksempelby Cykler' };
	let write = $derived(`mailto:${company.email}?subject=${encodeURIComponent(subjects[language])}`);
</script>

{#if language === 'da'}
	<h1>Kontakt</h1>
	<p>Butikken findes ikke, så her er ingen at skrive til om cykler. Vil du have en hjemmeside til din egen virksomhed, så skriv til Devantler Tech.</p>
	<p><a class="action" href={write}>Skriv om en hjemmeside</a></p>
	<p>Mail: <a href={write}>{company.email}</a>. Se også <a href={pages.privacy.da.path}>privatlivsteksten</a>.</p>
{:else}
	<h1>Contact</h1>
	<p>The shop doesn’t exist, so there is nobody to ask about bikes. If you want a website for your own business, write to Devantler Tech.</p>
	<p><a class="action" href={write}>Ask about a website</a></p>
	<p>Email: <a href={write}>{company.email}</a>. See also the <a href={pages.privacy.en.path}>privacy page</a>.</p>
{/if}
