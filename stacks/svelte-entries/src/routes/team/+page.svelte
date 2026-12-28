<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Registrations</title></svelte:head>

<h1>Registrations</h1>
{#if data.entries.length}
	<div class="table-wrap">
		<table>
			<caption>Current registrations</caption>
			<thead>
				<tr><th scope="col">Name</th><th scope="col">Email address</th><th scope="col">Received (UTC)</th></tr>
			</thead>
			<tbody>
				{#each data.entries as entry (entry.id)}
					<tr><td>{entry.name}</td><td>{entry.email}</td><td><time datetime={entry.received}>{entry.received.slice(0, 10)}</time></td></tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p>No registrations yet.</p>
{/if}
<p><a href={resolve('/team/export')} download>Download CSV</a></p>
<form method="POST" action="?/logout"><button>Sign out</button></form>

<style>
	.table-wrap { overflow-x: auto; }
	table { border-collapse: collapse; width: 100%; }
	caption { text-align: left; }
	th, td { padding: 0.55rem; border-bottom: 1px solid #b9c4ca; text-align: left; }
	td { overflow-wrap: anywhere; }
</style>
