<script lang="ts">
	import { page } from '$app/state';
	import { bookingHref, company, pages, phoneHref, type Language } from '#lib/site.js';
	import { words } from '#lib/text.js';

	let { language }: { language: Language } = $props();

	const fields = [
		{ name: 'name', type: 'text', autocomplete: 'name' },
		{ name: 'email', type: 'email', autocomplete: 'email' }
	] as const;

	let text = $derived(pages.contact[language]);
	let errors = $derived({ name: text.wrongName, email: text.wrongEmail, text: text.wrongText });
	let form = $derived(page.form as { message: Record<string, string>; wrong: string[]; failed: boolean } | null);
	const describedBy = (name: string) => (form?.wrong.includes(name) ? `${name}-wrong` : undefined);
</script>

{#snippet wrong(name: 'name' | 'email' | 'text')}
	{#if form?.wrong.includes(name)}<p class="wrong" id="{name}-wrong">{errors[name]}</p>{/if}
{/snippet}

<h1>{text.menu}</h1>
{#if bookingHref}
	<p><a class="action" href={bookingHref}>{words[language].book}</a></p>
{/if}
{#if page.data.sent}
	<p role="status">{text.sent}</p>
{:else}
	<p>{text.intro}</p>
	{#if form?.failed}
		<p role="alert">{text.failed} <a href="mailto:{company.email}">{company.email}</a>.</p>
	{:else if form}
		<p role="alert">{text.check}</p>
	{/if}
	<!-- The browser doesn't check the fields, so that everybody gets the same messages in the page's language. -->
	<form method="POST" novalidate>
		{#each fields as { name, type, autocomplete } (name)}
			<label for={name}>{text[name]}</label>
			<input id={name} {name} {type} {autocomplete} required value={form?.message[name] ?? ''}
				aria-invalid={form?.wrong.includes(name)} aria-describedby={describedBy(name)} />
			{@render wrong(name)}
		{/each}
		<label for="text">{text.text}</label>
		<textarea id="text" name="text" rows="8" required
			aria-invalid={form?.wrong.includes('text')} aria-describedby={describedBy('text')}>{form?.message.text ?? ''}</textarea>
		{@render wrong('text')}
		<div class="unseen" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off" /></div>
		<button class="action">{text.send}</button>
	</form>
	<p>{text.byEmail} <a href="mailto:{company.email}">{company.email}</a>.</p>
{/if}
{#if phoneHref}
	<p><a href={phoneHref}>{words[language].call} {company.phone}</a></p>
{/if}
<p><a href={pages.privacy[language].path}>{text.privacy}</a></p>

<style>
	label {
		display: block;
		margin-top: 1.25rem;
		font-weight: 650;
	}

	input,
	textarea {
		width: 100%;
		margin-top: 0.3rem;
		padding: 0.6rem;
		border: 1px solid var(--muted);
		border-radius: 0.3rem;
		background: #fff;
		color: inherit;
		font: inherit;
	}

	button {
		margin-top: 1.5rem;
		border: 0;
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}

	.wrong {
		margin-top: 0.3rem;
		color: #a3210f;
	}

	.unseen {
		position: absolute;
		left: -100rem;
	}
</style>
