<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';

	let { title, lang, back = false, children }: {
		title: string;
		lang: 'da' | 'en';
		back?: boolean;
		children: Snippet;
	} = $props();
	const other = $derived(lang === 'da' ? 'en' : 'da');
</script>

<svelte:head><title>{title}</title></svelte:head>

<div class="panel">
	<nav>
		{#if back}<a href="{resolve('/account')}?lang={lang}">{lang === 'da' ? 'Min konto' : 'My account'}</a>{/if}
		<form method="GET">
			<button name="lang" value={other} lang={other}>{other === 'da' ? 'Dansk' : 'English'}</button>
		</form>
	</nav>
	<h1>{title}</h1>
	{@render children()}
</div>

<style>
	.panel {
		margin: auto;
		max-width: 24rem;
		padding: clamp(1rem, 4vw, 2rem);
		border: 1px solid #cedbdd;
		border-radius: 0.75rem;
		background: white;
		overflow-wrap: anywhere;
	}
	nav { display: flex; gap: 1rem; }
	nav form { margin-left: auto; }
	nav button { padding: 0; border: 0; background: none; color: #0c5068; text-decoration: underline; }
	h1 { margin: 0.6em 0; line-height: 1.15; }
	.panel :global(form) { max-width: none; grid-template-columns: minmax(0, 1fr); }
	.panel :global(input) { min-width: 0; }
	.panel :global(button) { font-weight: 600; }
	.panel :global(.secondary) { background: white; color: #133b4b; }
	.panel :global([role='status']) { color: #175c40; }
</style>
