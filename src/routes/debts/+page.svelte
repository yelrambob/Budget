<script lang="ts">
	import { enhance } from '$app/forms';
	import { money, centsToInput } from '$lib/money';
	import { monthlyEquivalent, monthlyInterest, payoffMonths, todayISO } from '$lib/schedule';

	let { data, form } = $props();
	let editing = $state<number | null>(null);

	const total = $derived(data.debts.reduce((s, d) => s + (d.balance_cents ?? 0), 0));
	const minimums = $derived(data.debts.reduce((s, d) => s + monthlyEquivalent(d.amount_cents, d.frequency), 0));
	const interest = $derived(data.debts.reduce((s, d) => s + monthlyInterest(d.balance_cents ?? 0, d.apr_bp), 0));

	const today = todayISO();
	function daysAgo(iso: string | null) {
		if (!iso) return null;
		const [a, b] = [Date.parse(today), Date.parse(iso)];
		return Math.round((a - b) / 86_400_000);
	}

	function payoffLabel(months: number | null) {
		if (months === null) return 'Never at this payment';
		if (months === 0) return 'Paid off';
		const d = new Date();
		d.setMonth(d.getMonth() + months);
		const when = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
		const span = months < 12 ? `${months} mo` : `${Math.floor(months / 12)} yr ${months % 12 ? `${months % 12} mo` : ''}`;
		return `${when} (${span.trim()})`;
	}

	const done = () =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') editing = null;
		};
</script>

<div class="row head">
	<h1>Debts</h1>
	<span class="spacer"></span>
	<a class="btn primary" href="/bills/new">+ Add card or loan</a>
</div>

{#if data.debts.length === 0}
	<div class="card empty">
		<p>
			Track what you owe on credit cards and loans. Add one as a bill and check <strong>Track the balance I owe</strong>, or
			open an existing card or loan under Bills and turn it on.
		</p>
		<a class="btn primary" href="/bills/new">+ Add card or loan</a>
	</div>
{:else}
	<section class="summary">
		<div class="card stat">
			<span class="muted">Total owed</span>
			<strong class="num bad">{money(total)}</strong>
		</div>
		<div class="card stat">
			<span class="muted">Minimums / month</span>
			<strong class="num">{money(minimums)}</strong>
		</div>
		<div class="card stat">
			<span class="muted">Interest / month</span>
			<strong class="num">{interest ? `~${money(interest)}` : '—'}</strong>
		</div>
	</section>

	<ul class="card list debts">
		{#each data.debts as d (d.id)}
			{@const monthly = monthlyEquivalent(d.amount_cents, d.frequency)}
			{@const months = payoffMonths(d.balance_cents ?? 0, d.apr_bp, monthly)}
			{@const age = daysAgo(d.balance_updated)}
			<li>
				<div class="top">
					<div class="info">
						<a class="name" href="/bills/{d.id}">{d.name}</a>
						<span class="meta">
							Min {d.kind === 'variable' ? '~' : ''}{money(d.amount_cents)}
							{#if d.apr_bp !== null}· {d.apr_bp / 100}% APR · ~{money(monthlyInterest(d.balance_cents ?? 0, d.apr_bp))}/mo interest{/if}
							{#if data.synced.includes(d.id)}
								<span class="pill">🏦 From bank{d.balance_updated ? `, ${d.balance_updated}` : ''}</span>
							{:else if age !== null && age > 35}<span class="pill bad">Balance entered {age} days ago</span>{/if}
						</span>
						{#if d.notes}<span class="note">📝 {d.notes}</span>{/if}
					</div>
					<strong class="num amount">{money(d.balance_cents ?? 0)}</strong>
				</div>
				<div class="bottom">
					<span class="meta" class:bad={months === null}>
						Paid off: {payoffLabel(months)}{#if d.apr_bp === null && months !== null} · add the APR for a better estimate{/if}
					</span>
					<span class="spacer"></span>
					{#if editing !== d.id}
						<button class="btn small" onclick={() => (editing = d.id)}>Update balance</button>
					{/if}
				</div>
				{#if editing === d.id}
					<form method="POST" action="?/balance" use:enhance={done} class="row update">
						<input type="hidden" name="bill_id" value={d.id} />
						<input
							class="num"
							name="balance"
							inputmode="decimal"
							value={centsToInput(d.balance_cents ?? 0)}
							aria-label="Balance owed"
						/>
						<button class="btn small primary">Save</button>
						<button type="button" class="btn small" onclick={() => (editing = null)}>Cancel</button>
					</form>
					{#if form?.error && form.id === d.id}<p class="error">{form.error}</p>{/if}
				{/if}
			</li>
		{/each}
	</ul>

	<p class="muted note">
		Balances marked 🏦 come from your bank each sync. For the others, payments you mark as paid come off automatically,
		but new charges and interest don't, so update them from your statement now and then.
	</p>
{/if}

<style>
	.head h1 {
		margin: 0;
	}

	.head {
		margin-bottom: 0.75rem;
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.75rem;
	}

	@media (max-width: 640px) {
		.summary {
			grid-template-columns: 1fr 1fr;
		}
	}

	.stat {
		display: grid;
		gap: 0.2rem;
		padding: 0.85rem 1rem;
	}

	.stat span {
		font-size: 0.8rem;
		font-weight: 600;
	}

	.stat strong {
		font-size: 1.3rem;
	}

	.debts {
		padding: 0 0.75rem;
		margin-top: 1rem;
	}

	.debts li {
		display: grid;
		gap: 0.35rem;
		padding: 0.75rem 0;
	}

	.top,
	.bottom {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.info {
		flex: 1;
		display: grid;
		min-width: 0;
	}

	.name {
		color: var(--text);
		text-decoration: none;
		font-weight: 600;
	}

	.meta {
		font-size: 0.8rem;
		color: var(--muted);
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
	}

	.meta.bad {
		color: var(--bad);
	}

	.pill.bad {
		color: var(--bad);
		background: color-mix(in srgb, var(--bad) 12%, transparent);
	}

	.note {
		font-size: 0.8rem;
		color: var(--muted);
		white-space: pre-wrap;
	}

	.amount {
		font-size: 1.1rem;
	}

	.update input {
		width: 8rem;
		text-align: right;
	}

	.note {
		font-size: 0.85rem;
		margin-top: 1rem;
	}
</style>
