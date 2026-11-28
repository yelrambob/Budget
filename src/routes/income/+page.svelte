<script lang="ts">
	import { enhance } from '$app/forms';
	import { money, centsToInput } from '$lib/money';
	import { FREQUENCIES, monthlyEquivalent, todayISO, type Frequency } from '$lib/schedule';
	import type { Income } from '$lib/types';

	let { data, form } = $props();
	let editing = $state<number | 'new' | null>(null);

	const monthly = $derived(
		data.income.filter((i) => i.active).reduce((s, i) => s + monthlyEquivalent(i.amount_cents, i.frequency), 0)
	);

	const done = () =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') editing = null;
		};
</script>

{#snippet incomeForm(i?: Income)}
	<form method="POST" action="?/save" use:enhance={done} class="stack editform">
		{#if form?.error && (form.id ?? 'new') === (i?.id ?? 'new')}<p class="error">{form.error}</p>{/if}
		<input type="hidden" name="id" value={i?.id ?? ''} />
		<div class="grid-2">
			<label>Name <input name="name" value={i?.name ?? ''} placeholder="e.g. Paycheck" required /></label>
			<label>
				Amount ($)
				<input name="amount" inputmode="decimal" value={i ? centsToInput(i.amount_cents) : ''} placeholder="0.00" required />
			</label>
			<label>
				How often
				<select name="frequency" value={i?.frequency ?? 'biweekly'}>
					{#each Object.entries(FREQUENCIES) as [value, label]}
						<option {value}>{label}</option>
					{/each}
				</select>
			</label>
			<label>Next pay date <input type="date" name="start_date" value={i?.start_date ?? todayISO()} required /></label>
		</div>
		<div class="row">
			<button class="btn primary">{i ? 'Save' : 'Add income'}</button>
			<button type="button" class="btn" onclick={() => (editing = null)}>Cancel</button>
			<span class="spacer"></span>
			{#if i}
				<button class="btn danger" formaction="?/delete" onclick={(e) => !confirm(`Delete "${i.name}"?`) && e.preventDefault()}>
					Delete
				</button>
			{/if}
		</div>
	</form>
{/snippet}

<div class="row head">
	<h1>Income</h1>
	<span class="spacer"></span>
	{#if editing !== 'new'}<button class="btn primary" onclick={() => (editing = 'new')}>+ Add income</button>{/if}
</div>

{#if data.income.length > 0}
	<p class="muted">About <strong class="num">{money(monthly)}</strong> per month.</p>
{/if}

{#if editing === 'new'}
	<div class="card">{@render incomeForm()}</div>
{/if}

{#if data.income.length === 0 && editing !== 'new'}
	<div class="card empty">
		<p>Add your paychecks or other income so the month view can show what's left over.</p>
		<button class="btn primary" onclick={() => (editing = 'new')}>+ Add income</button>
	</div>
{:else if data.income.length > 0}
	<ul class="card list items">
		{#each data.income as i (i.id)}
			<li>
				{#if editing === i.id}
					{@render incomeForm(i)}
				{:else}
					<button class="item" onclick={() => (editing = i.id)}>
						<span class="info">
							<span class="name">{i.name}</span>
							<span class="muted meta">{FREQUENCIES[i.frequency as Frequency] ?? i.frequency}</span>
						</span>
						<span class="num amount good">{money(i.amount_cents)}</span>
						<span class="muted">✎</span>
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.head h1 {
		margin: 0;
	}

	.head {
		margin-bottom: 0.75rem;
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
		gap: 0.75rem;
		width: 100%;
		padding: 0.75rem 0;
		cursor: pointer;
	}

	.info {
		flex: 1;
		display: grid;
	}

	.name,
	.amount {
		font-weight: 600;
	}

	.meta {
		font-size: 0.8rem;
	}

	.editform {
		padding: 0.75rem 0;
	}
</style>
