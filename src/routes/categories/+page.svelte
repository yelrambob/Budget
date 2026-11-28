<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Category } from '$lib/types';

	let { data, form } = $props();
	let editing = $state<number | 'new' | null>(null);

	const done = () =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') editing = null;
		};
</script>

{#snippet catForm(c?: Category)}
	<form method="POST" action="?/save" use:enhance={done} class="stack editform">
		{#if form?.error && (form.id ?? 'new') === (c?.id ?? 'new')}<p class="error">{form.error}</p>{/if}
		<input type="hidden" name="id" value={c?.id ?? ''} />
		<div class="fields">
			<label class="icon-field">Icon <input name="icon" value={c?.icon ?? '📦'} maxlength="8" /></label>
			<label class="name-field">Name <input name="name" value={c?.name ?? ''} required /></label>
			<label class="color-field">Color <input type="color" name="color" value={c?.color ?? '#64748b'} /></label>
		</div>
		<div class="row">
			<button class="btn primary">{c ? 'Save' : 'Add category'}</button>
			<button type="button" class="btn" onclick={() => (editing = null)}>Cancel</button>
			<span class="spacer"></span>
			{#if c}
				<button
					class="btn danger"
					formaction="?/delete"
					onclick={(e) =>
						!confirm(`Delete "${c.name}"? Bills in it become Uncategorized (they are not deleted).`) &&
						e.preventDefault()}
				>
					Delete
				</button>
			{/if}
		</div>
	</form>
{/snippet}

<div class="row head">
	<h1>Categories</h1>
	<span class="spacer"></span>
	{#if editing !== 'new'}<button class="btn primary" onclick={() => (editing = 'new')}>+ Add category</button>{/if}
</div>
<p class="muted">Group your bills however you like. Tap one to rename it or change its icon and color.</p>

{#if editing === 'new'}
	<div class="card">{@render catForm()}</div>
{/if}

<ul class="card list items">
	{#each data.categories as c (c.id)}
		<li>
			{#if editing === c.id}
				{@render catForm(c)}
			{:else}
				<button class="item" onclick={() => (editing = c.id)}>
					<span class="swatch" style="background: {c.color}"></span>
					<span class="icon">{c.icon}</span>
					<span class="name">{c.name}</span>
					<span class="muted">✎</span>
				</button>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.head h1 {
		margin: 0;
	}

	.items {
		padding: 0 0.75rem;
		margin-top: 1rem;
	}

	.item {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.7rem;
		width: 100%;
		padding: 0.7rem 0;
		cursor: pointer;
	}

	.swatch {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}

	.icon {
		font-size: 1.2rem;
	}

	.name {
		flex: 1;
		font-weight: 600;
	}

	.fields {
		display: grid;
		grid-template-columns: 5rem 1fr 5rem;
		gap: 0.75rem;
	}

	input[type='color'] {
		padding: 0.2rem;
		height: 2.75rem;
	}

	.icon-field input {
		text-align: center;
	}

	.editform {
		padding: 0.75rem 0;
	}
</style>
