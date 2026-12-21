<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { FREQUENCIES, todayISO } from '$lib/schedule';
	import { centsToInput } from '$lib/money';
	import { PRESETS } from '$lib/presets';
	import type { Bill, Category } from '$lib/types';

	interface Props {
		categories: Category[];
		bill?: Bill;
		error?: string;
	}
	let { categories, bill, error }: Props = $props();

	// Form fields start from the bill being edited (the edit page re-mounts this per bill).
	const init = untrack(() => bill);
	let name = $state(init?.name ?? '');
	let amount = $state(init ? centsToInput(init.amount_cents) : '');
	let categoryId = $state<number | null>(init?.category_id ?? null);
	let frequency = $state(init?.frequency ?? 'monthly');
	let startDate = $state(init?.start_date ?? todayISO());
	let kind = $state(init?.kind ?? 'fixed');
	let autopay = $state(!!init?.autopay);
	let notes = $state(init?.notes ?? '');
	let active = $state(init ? !!init.active : true);
	let tracksBalance = $state(init ? init.balance_cents !== null : false);
	let balance = $state(init?.balance_cents != null ? centsToInput(init.balance_cents) : '');
	let apr = $state(init?.apr_bp != null ? String(init.apr_bp / 100) : '');
	const isDebtCategory = (id: number | null) => categories.find((c) => c.id === id)?.name === 'Credit Cards & Debt';

	let presetFilter = $state<number | null>(null);
	const catByName = $derived(new Map(categories.map((c) => [c.name, c])));
	const visiblePresets = $derived(
		PRESETS.filter((p) => {
			const c = catByName.get(p.category);
			return presetFilter === null || c?.id === presetFilter;
		})
	);

	function applyPreset(p: (typeof PRESETS)[number]) {
		name = p.name;
		categoryId = catByName.get(p.category)?.id ?? null;
		tracksBalance = isDebtCategory(categoryId);
		kind = p.kind ?? 'fixed';
		frequency = p.frequency ?? 'monthly';
		document.getElementById('amount')?.focus();
	}

	function pickCategory(id: number) {
		categoryId = id;
		if (!bill) tracksBalance = isDebtCategory(id);
		if (!bill) presetFilter = id;
	}
</script>

<form method="POST" action="?/save" use:enhance class="stack">
	{#if error}<p class="error">{error}</p>{/if}

	<section class="card stack">
		<span class="section-title">Category</span>
		<div class="cat-grid" role="radiogroup" aria-label="Category">
			{#each categories as c}
				<button
					type="button"
					role="radio"
					aria-checked={categoryId === c.id}
					class="cat-tile"
					class:selected={categoryId === c.id}
					style="--c: {c.color}"
					onclick={() => pickCategory(c.id)}
				>
					<span class="icon">{c.icon}</span>
					<span>{c.name}</span>
				</button>
			{/each}
		</div>
		<input type="hidden" name="category_id" value={categoryId ?? ''} />
	</section>

	{#if !bill}
		<section class="card stack">
			<div class="row">
				<span class="section-title">Quick pick</span>
				<span class="spacer"></span>
				{#if presetFilter !== null}
					<button type="button" class="btn small" onclick={() => (presetFilter = null)}>Show all</button>
				{/if}
			</div>
			<div class="presets">
				{#each visiblePresets as p}
					<button type="button" class="pill preset" class:on={name === p.name} onclick={() => applyPreset(p)}>
						{catByName.get(p.category)?.icon ?? ''}
						{p.name}
					</button>
				{:else}
					<span class="muted">No presets for this category — just type a name below.</span>
				{/each}
			</div>
		</section>
	{/if}

	<section class="card stack">
		<div class="grid-2">
			<label>
				Name
				<input name="name" bind:value={name} placeholder="e.g. Netflix" required autocomplete="off" />
			</label>
			<label>
				{tracksBalance ? 'Minimum payment ($)' : 'Amount ($)'}
				<input id="amount" name="amount" bind:value={amount} inputmode="decimal" placeholder="0.00" required />
			</label>
			<label>
				How often
				<select name="frequency" bind:value={frequency}>
					{#each Object.entries(FREQUENCIES) as [value, label]}
						<option {value}>{label}</option>
					{/each}
				</select>
			</label>
			<label>
				{frequency === 'once' ? 'Due date' : 'Next due date'}
				<input type="date" name="start_date" bind:value={startDate} required />
			</label>
		</div>

		<div class="segmented" role="radiogroup" aria-label="Amount type">
			<label class:on={kind === 'fixed'}>
				<input type="radio" name="kind" value="fixed" bind:group={kind} />
				Same amount every time
			</label>
			<label class:on={kind === 'variable'}>
				<input type="radio" name="kind" value="variable" bind:group={kind} />
				Amount changes (estimate)
			</label>
		</div>

		<label class="check">
			<input type="checkbox" name="tracks_balance" bind:checked={tracksBalance} /> Track the balance I owe (credit card, loan)
		</label>
		{#if tracksBalance}
			<div class="grid-2 balance-box">
				<label>
					Balance owed ($)
					<input name="balance" bind:value={balance} inputmode="decimal" placeholder="0.00" required />
					{#if bill?.balance_updated}
						<span class="hint-line">Last entered {bill.balance_updated}; payments you mark come off it.</span>
					{:else}
						<span class="hint-line">From your latest statement or app. Payments you mark come off it.</span>
					{/if}
				</label>
				<label>
					Interest rate (APR %)
					<input name="apr" bind:value={apr} inputmode="decimal" placeholder="e.g. 24.99 (optional)" />
					<span class="hint-line">Used to estimate when it'll be paid off.</span>
				</label>
			</div>
		{/if}

		<label class="check"><input type="checkbox" name="autopay" bind:checked={autopay} /> Autopay is set up</label>
		{#if bill}
			<input type="hidden" name="active" value={active ? '1' : ''} />
			<label class="check">
				<input type="checkbox" bind:checked={active} /> Active (uncheck to pause without deleting)
			</label>
		{/if}

		<label>
			Notes
			<textarea name="notes" rows="2" bind:value={notes} placeholder="Account #, website, anything useful"></textarea>
		</label>
	</section>

	<div class="row">
		<button class="btn primary">{bill ? 'Save changes' : 'Add bill'}</button>
		<a class="btn" href="/bills">Cancel</a>
		<span class="spacer"></span>
		{#if bill}
			<button
				class="btn danger"
				formaction="?/delete"
				onclick={(e) => {
					if (!confirm(`Delete "${bill.name}" and its payment history?`)) e.preventDefault();
				}}>Delete</button
			>
		{/if}
	</div>
</form>

<style>
	.section-title {
		font-weight: 700;
		font-size: 0.9rem;
	}

	.cat-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 0.5rem;
	}

	.cat-tile {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		text-align: left;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		padding: 0.6rem 0.7rem;
		border-radius: 10px;
		border: 1.5px solid var(--border);
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
		line-height: 1.2;
	}

	.cat-tile .icon {
		font-size: 1.2rem;
	}

	.cat-tile.selected {
		border-color: var(--c);
		background: color-mix(in srgb, var(--c) 14%, var(--surface));
	}

	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.preset {
		font-size: 0.85rem;
		padding: 0.35rem 0.7rem;
		border: 1px solid var(--border);
		cursor: pointer;
		color: var(--text);
		font-family: inherit;
	}

	.preset.on {
		border-color: var(--accent);
		color: var(--accent);
	}

	.balance-box {
		padding: 0.75rem;
		border-radius: 10px;
		background: var(--surface-2);
	}

	.hint-line {
		font-size: 0.78rem;
		color: var(--muted);
		font-weight: normal;
	}

	.segmented {
		display: grid;
		grid-template-columns: 1fr 1fr;
		background: var(--surface-2);
		border-radius: 10px;
		padding: 3px;
		gap: 3px;
	}

	.segmented label {
		display: block;
		text-align: center;
		padding: 0.5rem;
		border-radius: 8px;
		cursor: pointer;
		font-weight: 600;
		font-size: 0.85rem;
	}

	.segmented label.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}

	.segmented input {
		position: absolute;
		opacity: 0;
		width: 0;
		height: 0;
	}
</style>
