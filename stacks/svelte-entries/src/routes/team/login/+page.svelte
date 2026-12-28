<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head><title>Team sign-in</title></svelte:head>

<h1>Team sign-in</h1>
{#if form?.message}<p role="alert">{form.message}</p>{/if}
<form method="POST">
	<label for="access-key">Team access key</label>
	<input id="access-key" type="password" name="accessKey" autocomplete="current-password" maxlength="43" required />
	<button>Sign in</button>
</form>
<p><a href={resolve('/')}>Back to registration</a></p>
