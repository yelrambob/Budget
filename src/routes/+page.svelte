<script lang="ts">
	import { enhance } from '$app/forms';
	import { money, centsToInput } from '$lib/money';
	import { monthLabel, shortDate, todayISO } from '$lib/schedule';

	let { data, form } = $props();

	const shift = (delta: number) => {
		const d = new Date(data.y, data.m - 1 + delta, 1);
		return `?m=${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
	};

	const today = todayISO();
	const status = (dueDate: string, paid: boolean) =>
		paid ? 'paid' : dueDate < today ? 'overdue' : dueDate <= addDays(today, 7) ? 'soon' : 'upcoming';

	function addDays(iso: string, n: number) {
		const [y, m, d] = iso.split('-').map(Number);
		const t = new Date(Date.UTC(y, m - 1, d + n));
		return t.toISOString().slice(0, 10);
	}

	const maxCat = $derived(Math.max(1, ...data.byCategory.map((c) => c.total)));
	const paidPct = $derived(data.totals.bills ? (data.totals.paid / data.totals.bills) * 100 : 0);
</script>

<div class="monthbar">
	<a class="btn small" href={shift(-1)} aria-label="Previous month">‹</a>
	<h1>{monthLabel(data.y, data.m)}</h1>
	<a class="btn small" href={shift(1)} aria-label="Next month">›</a>
</div>

<section class="summary">
	<div class="card stat">
		<span class="muted">Income</span>
		<strong class="num">{money(data.totals.income)}</strong>
	</div>
	<div class="card stat">
		<span class="muted">Bills</span>
		<strong class="num">{money(data.totals.bills)}</strong>
	</div>
	<div class="card stat">
		<span class="muted">Still to pay</span>
		<strong class="num">{money(data.totals.remaining)}</strong>
	</div>
	<div class="card stat">
		<span class="muted">Left over</span>
		<strong class="num" class:good={data.totals.leftover >= 0} class:bad={data.totals.leftover < 0}>
			{money(data.totals.leftover)}
		</strong>
	</div>
</section>

{#if data.totals.bills > 0}
	<div class="progress" title="{Math.round(paidPct)}% paid">
		<div style="width: {paidPct}%"></div>
	</div>
	<p class="muted progress-label">{money(data.totals.paid)} paid of {money(data.totals.bills)}</p>
{/if}

{#if form?.error}<p class="error">{form.error}</p>{/if}

<h2>Due this month</h2>
{#if data.due.length === 0}
	<div class="card empty">
		<p>No bills due this month yet.</p>
		<a class="btn primary" href="/bills/new">+ Add your first bill</a>
	</div>
{:else}
	<ul class="card list due">
		{#each data.due as item (item.bill.id + item.due_date)}
			{@const st = status(item.due_date, !!item.paid)}
			<li class={st}>
				<span class="dot" style="background: {item.category?.color ?? 'var(--muted)'}"></span>
				<div class="info">
					<a class="name" href="/bills/{item.bill.id}">{item.category?.icon ?? '📦'} {item.bill.name}</a>
					<span class="meta">
						{shortDate(item.due_date)}
						{#if st === 'overdue'}<span class="pill bad">Overdue</span>{/if}
						{#if st === 'soon'}<span class="pill">Due soon</span>{/if}
						{#if item.bill.autopay}<span class="pill">Autopay</span>{/if}
					</span>
				</div>

				{#if item.paid}
					<span class="num amount paid-amt">{money(item.paid.amount_cents)}</span>
					<form method="POST" action="?/unpay" use:enhance>
						<input type="hidden" name="bill_id" value={item.bill.id} />
						<input type="hidden" name="due_date" value={item.due_date} />
						<button class="btn small paid-btn" title="Mark as unpaid">✓ Paid</button>
					</form>
				{:else}
					<form method="POST" action="?/pay" use:enhance class="payform">
						<input type="hidden" name="bill_id" value={item.bill.id} />
						<input type="hidden" name="due_date" value={item.due_date} />
						{#if item.bill.kind === 'variable'}
							<input
								class="amt-input num"
								name="amount"
								inputmode="decimal"
								value={centsToInput(item.bill.amount_cents)}
								aria-label="Amount paid"
							/>
						{:else}
							<span class="num amount">{money(item.bill.amount_cents)}</span>
						{/if}
						<button class="btn small primary">Pay</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if data.byCategory.length > 0}
	<h2>By category</h2>
	<div class="card cats">
		{#each data.byCategory as c}
			<div class="cat">
				<span class="label">{c.category?.icon ?? '📦'} {c.category?.name ?? 'Uncategorized'}</span>
				<span class="num">{money(c.total)}</span>
				<div class="bar">
					<div style="width: {(c.total / maxCat) * 100}%; background: {c.category?.color ?? 'var(--muted)'}"></div>
				</div>
			</div>
		{/each}
	</div>
{/if}

{#if data.incomeItems.length === 0}
	<p class="muted hint">Tip: <a href="/income">add your income</a> to see what's left over each month.</p>
{/if}

<style>
	.monthbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}

	.monthbar h1 {
		margin: 0;
		text-align: center;
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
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

	.progress {
		height: 8px;
		background: var(--surface-2);
		border-radius: 999px;
		overflow: hidden;
		margin-top: 1rem;
	}

	.progress div {
		height: 100%;
		background: var(--accent);
		border-radius: 999px;
		transition: width 0.3s;
	}

	.progress-label {
		font-size: 0.8rem;
		margin: 0.35rem 0 0;
	}

	.due {
		padding: 0.25rem 0.75rem;
	}

	.due li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.7rem 0;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
	}

	.info {
		flex: 1;
		min-width: 0;
		display: grid;
	}

	.name {
		color: var(--text);
		text-decoration: none;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: 0.8rem;
		color: var(--muted);
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
	}

	.pill.bad {
		color: var(--bad);
		background: color-mix(in srgb, var(--bad) 12%, transparent);
	}

	li.paid .name {
		color: var(--muted);
		text-decoration: line-through;
	}

	.amount {
		font-weight: 600;
	}

	.paid-amt {
		color: var(--muted);
	}

	.payform {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.amt-input {
		width: 6.5rem;
		padding: 0.3rem 0.5rem;
		text-align: right;
	}

	.paid-btn {
		color: var(--good);
	}

	.cats {
		display: grid;
		gap: 0.8rem;
	}

	.cat {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.3rem 1rem;
		font-size: 0.9rem;
	}

	.bar {
		grid-column: 1 / -1;
		height: 6px;
		background: var(--surface-2);
		border-radius: 999px;
		overflow: hidden;
	}

	.bar div {
		height: 100%;
		border-radius: 999px;
	}

	.hint {
		margin-top: 1.5rem;
		font-size: 0.9rem;
	}
</style>
