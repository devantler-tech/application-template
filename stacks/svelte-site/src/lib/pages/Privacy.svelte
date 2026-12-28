<script lang="ts">
	import { company, siteName, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
</script>

{#if language === 'da'}
	<h1>Privatliv</h1>
	<p>{siteName} er ansvarlig for de oplysninger, du giver os. Skriv til <a href="mailto:{company.email}">{company.email}</a>, hvis du har spørgsmål.</p>
	<h2>Når du besøger siden</h2>
	<p>Siden sætter ingen cookies og henter intet fra andre firmaer.</p>
	<h2>Når du skriver til os</h2>
	<p>Pladsholder: Skriv, hvad I gemmer, hvorfor I må gemme det, hvem der ellers ser det, og hvornår I sletter det.</p>
	<h2>Dine rettigheder</h2>
	<p>
		Du kan få at vide, hvad vi har gemt om dig, og bede os rette eller slette det. Du kan også klage til
		<a href="https://www.datatilsynet.dk/">Datatilsynet</a>.
	</p>
{:else}
	<h1>Privacy</h1>
	<p>{siteName} is responsible for the details you give us. Write to <a href="mailto:{company.email}">{company.email}</a> if you have questions.</p>
	<h2>When you visit this site</h2>
	<p>The site sets no cookies and loads nothing from other companies.</p>
	<h2>When you write to us</h2>
	<p>Placeholder: Say what you keep, why you may keep it, who else sees it, and when you delete it.</p>
	<h2>Your rights</h2>
	<p>
		You can ask what we have stored about you, and have it corrected or deleted. You can also complain to the
		<a href="https://www.datatilsynet.dk/english">Danish Data Protection Agency</a>.
	</p>
{/if}
