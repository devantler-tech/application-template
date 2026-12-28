<script lang="ts">
	let { children } = $props();
</script>

<main>
	{@render children()}
</main>

<style>
	:global(body) {
		margin: 0;
		color: #15252c;
		background: #f3f6f7;
		font: 1rem/1.5 system-ui, sans-serif;
	}
	main {
		max-width: 46rem;
		margin: 0 auto;
		padding: clamp(1.25rem, 5vw, 3rem);
	}
	:global(form) { display: grid; gap: 0.6rem; max-width: 22rem; }
	:global(form label) { font-weight: 650; }
	:global(form input:not([type='hidden'])), :global(button) {
		font: inherit;
		padding: 0.65rem;
		border: 1px solid #576772;
		border-radius: 0.25rem;
	}
	:global(button) {
		justify-self: start;
		background: #133b4b;
		color: #fff;
		cursor: pointer;
	}
	:global(a) { color: #0c5068; }
	:global(:focus-visible) { outline: 3px solid #146da0; outline-offset: 3px; }
	:global(.error) { color: #9c132c; margin: 0; }
</style>
