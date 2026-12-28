<script lang="ts">
	import Site from '../[...path]/+page.svelte';
	import type { PageProps } from './$types';

	let { data, params }: PageProps = $props();
</script>

<Site {data} {params} />
