<script lang="ts">
	import { page } from '$app/state';
	import NotFound from './404/+page.svelte';
	import { company, languages } from '#lib/site.js';
	import { words } from '#lib/text.js';
</script>

{#if page.status === 404}
	<NotFound />
{:else}
	<main>
		<h1>{words[languages[0]].error}</h1>
		{#each languages as language (language)}
			<p lang={language}>{words[language].retry} <a href="mailto:{company.email}">{company.email}</a>.</p>
		{/each}
	</main>
{/if}
