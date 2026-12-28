<script lang="ts">
	import { money } from '$lib/money';
	import { FREQUENCIES, monthlyEquivalent, type Frequency } from '$lib/schedule';
	import type { Bill, Category } from '$lib/types';

	let { data } = $props();

	const groups = $derived.by(() => {
		const map = new Map<number | null, { category: Category | null; bills: Bill[] }>();
		for (const c of data.categories) map.set(c.id, { category: c, bills: [] });
		for (const b of data.bills) {
			const key = b.category_id !== null && map.has(b.category_id) ? b.category_id : null;
			if (!map.has(key)) map.set(key, { category: null, bills: [] });
			map.get(key)!.bills.push(b);
		}
		return [...map.values()].filter((g) => g.bills.length > 0);
	});

	const monthlyTotal = $derived(
		data.bills.filter((b) => b.active).reduce((s, b) => s + monthlyEquivalent(b.amount_cents, b.frequency), 0)
	);
	const groupMonthly = (bills: Bill[]) =>
		bills.filter((b) => b.active).reduce((s, b) => s + monthlyEquivalent(b.amount_cents, b.frequency), 0);
</script>

<div class="row head">
	<h1>Bills</h1>
	<span class="spacer"></span>
	<a class="btn" href="/categories">🏷️ Categories</a>
	<a class="btn primary" href="/bills/new">+ Add bill</a>
</div>

{#if data.bills.length === 0}
	<div class="card empty">
		<p>No bills yet. Add rent, credit cards, streaming, utilities — anything that repeats.</p>
		<a class="btn primary" href="/bills/new">+ Add your first bill</a>
	</div>
{:else}
	<p class="muted">
		About <strong class="num">{money(monthlyTotal)}</strong> per month across {data.bills.filter((b) => b.active)
			.length} active bills.
	</p>

	{#each groups as g}
		<div class="row group-head">
			<h2>{g.category?.icon ?? '📦'} {g.category?.name ?? 'Uncategorized'}</h2>
			<span class="spacer"></span>
			<span class="muted num">{money(groupMonthly(g.bills))}/mo</span>
		</div>
		<ul class="card list bills">
			{#each g.bills as b}
				<li class:inactive={!b.active}>
					<a href="/bills/{b.id}">
						<span class="info">
							<span class="name">{b.name}</span>
							<span class="meta">
								{FREQUENCIES[b.frequency as Frequency] ?? b.frequency}
								{#if b.kind === 'variable'}<span class="pill">Varies</span>{/if}
								{#if b.autopay}<span class="pill">Autopay</span>{/if}
								{#if !b.active}<span class="pill">Paused</span>{/if}
								{#if b.balance_cents !== null}<span class="pill">Owe {money(b.balance_cents)}</span>{/if}
								{#if b.apr_bp !== null}<span class="pill">{b.apr_bp / 100}% APR</span>{/if}
							</span>
							{#if b.notes}<span class="note">📝 {b.notes}</span>{/if}
						</span>
						<span class="num amount">{b.kind === 'variable' ? '~' : ''}{money(b.amount_cents)}</span>
						<span class="chev">›</span>
					</a>
				</li>
			{/each}
		</ul>
	{/each}
{/if}

<style>
	.head h1 {
		margin: 0;
	}

	.group-head h2 {
		margin-bottom: 0.5rem;
	}

	.bills {
		padding: 0 0.75rem;
	}

	.bills a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 0;
		color: inherit;
		text-decoration: none;
	}

	.info {
		flex: 1;
		display: grid;
		min-width: 0;
	}

	.name {
		font-weight: 600;
	}

	.meta {
		display: flex;
		gap: 0.35rem;
		align-items: center;
		font-size: 0.8rem;
		color: var(--muted);
		flex-wrap: wrap;
	}

	.note {
		font-size: 0.8rem;
		color: var(--muted);
		white-space: pre-wrap;
	}

	.amount {
		font-weight: 600;
	}

	.chev {
		color: var(--muted);
		font-size: 1.3rem;
	}

	.inactive {
		opacity: 0.55;
	}
</style>
