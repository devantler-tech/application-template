<script lang="ts">
	import type { Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
</script>

{#if language === 'da'}
	<h1>Privatliv</h1>
	<p>Siden sætter ingen cookies og henter intet fra andre firmaer.</p>
	<p>Devantler Tech står bag siden og er ansvarlig for de oplysninger, du sender. Læs <a href="https://devantler.tech/da/privacy/">Devantler Techs privatlivstekst</a>.</p>
{:else}
	<h1>Privacy</h1>
	<p>The site sets no cookies and loads nothing from other companies.</p>
	<p>Devantler Tech runs the site and is responsible for the details you send. Read <a href="https://devantler.tech/privacy/">Devantler Tech's privacy page</a>.</p>
{/if}
