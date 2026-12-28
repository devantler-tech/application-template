<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Register</title></svelte:head>

<h1>Register</h1>
{#if data.sent}
	<p role="status">Your registration was received.</p>
{:else}
	<p>The organizing team uses these details to manage registrations.</p>
	{#if form?.message}<p role="alert">{form.message}</p>{/if}
	<form method="POST">
		<input type="hidden" name="submission" value={data.submission} />
		<label for="name">Name</label>
		<input id="name" name="name" value={form?.values.name ?? ''} autocomplete="name" required maxlength="120"
			aria-invalid={Boolean(form?.errors.name)} aria-describedby={form?.errors.name ? 'name-error' : undefined} />
		{#if form?.errors.name}<p class="error" id="name-error">{form.errors.name}</p>{/if}
		<label for="email">Email address</label>
		<input id="email" name="email" value={form?.values.email ?? ''} type="email" autocomplete="email" required maxlength="254"
			aria-invalid={Boolean(form?.errors.email)} aria-describedby={form?.errors.email ? 'email-error' : undefined} />
		{#if form?.errors.email}<p class="error" id="email-error">{form.errors.email}</p>{/if}
		<button>Send registration</button>
	</form>
{/if}
<p><a href={resolve('/team')}>Team area</a></p>
