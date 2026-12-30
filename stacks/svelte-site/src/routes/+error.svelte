<script lang="ts">
	import { page } from '$app/state';
	import NotFound from './404/+page.svelte';
	import { company } from '#lib/site.js';
</script>

{#if page.status === 404}
	<NotFound />
{:else}
	<main>
		<h1>Noget gik galt</h1>
		<p>Prøv igen om lidt, eller skriv til <a href="mailto:{company.email}">{company.email}</a>.</p>
		<p lang="en">Something went wrong. Try again in a moment, or write to us by email.</p>
	</main>
{/if}
