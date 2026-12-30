<script lang="ts">
	import { languages } from '#lib/site.js';

	const english = languages.includes('en');
</script>

<svelte:head>
	<title>Siden findes ikke{english ? ' / Page not found' : ''}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<h1>Siden findes ikke</h1>
	<p><a href="/">Gå til forsiden</a></p>
	{#if english}<p lang="en">This page does not exist. <a href="/en/">Go to the front page</a></p>{/if}
</main>
