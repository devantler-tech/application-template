<script lang="ts">
	import { company, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const mail = (subject: string) => `mailto:${company.email}?subject=${encodeURIComponent(subject)}`;
</script>

{#if language === 'da'}
	<h1>Åbningstider og kontakt</h1>
	<p>Butikken findes ikke, så her er ingen at skrive til om cykler. Vil du have en hjemmeside til din egen virksomhed, så skriv til Devantler Tech.</p>
	<p><a class="action" href={mail('Hjemmeside som Eksempelby Cykler')}>Skriv om en hjemmeside</a></p>
{:else}
	<h1>Opening hours and contact</h1>
	<p>The shop doesn't exist, so there is nobody to ask about bikes. If you want a website for your own business, write to Devantler Tech.</p>
	<p><a class="action" href={mail('Website like Eksempelby Cykler')}>Ask about a website</a></p>
{/if}
