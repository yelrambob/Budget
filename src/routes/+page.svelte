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

	const monthPrefix = $derived(`${data.y}-${String(data.m).padStart(2, '0')}`);
	const extraDefaultDate = $derived(today.startsWith(monthPrefix) ? today : `${monthPrefix}-01`);
	let addingExtra = $state(false);
	const extraDone = () =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') addingExtra = false;
		};
	const hasIncome = $derived(data.incomeItems.length > 0 || data.extras.length > 0);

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
		{#if data.totals.pendingIncome > 0}
			<small class="muted">{money(data.totals.received)} received</small>
		{/if}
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
		{#if data.totals.pendingIncome > 0}
			<small class="muted" title="Money received so far minus all of this month's bills">
				<span class:bad={data.totals.leftoverReceived < 0}>{money(data.totals.leftoverReceived)}</span> with only what's in
			</small>
		{/if}
	</div>
</section>

{#if data.money}
	<a class="money" href="/accounts" title="See accounts">
		<span class="mstat">
			<span class="muted">Total assets</span>
			<strong class="num">{money(data.money.assets)}</strong>
		</span>
		<span class="mstat">
			<span class="muted">Selected accounts</span>
			<strong class="num">{money(data.money.selected)}</strong>
		</span>
		<span class="mstat">
			<span class="muted">Total debt</span>
			<strong class="num" class:bad={data.money.debt > 0}>{money(data.money.debt)}</strong>
		</span>
	</a>
{/if}

{#if data.totals.bills > 0}
	<div class="progress" title="{Math.round(paidPct)}% paid">
		<div style="width: {paidPct}%"></div>
	</div>
	<p class="muted progress-label">{money(data.totals.paid)} paid of {money(data.totals.bills)}</p>
{/if}

{#if form?.error}<p class="error">{form.error}</p>{/if}

{#if data.toReview > 0}
	<a class="card review-banner" href="/activity">
		🏦 {data.toReview} bank transaction{data.toReview === 1 ? '' : 's'} to check <span class="spacer"></span> Review ›
	</a>
{/if}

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

<div class="row section-head">
	<h2>Income this month</h2>
	<span class="spacer"></span>
	{#if !addingExtra}
		<button class="btn small" onclick={() => (addingExtra = true)}>+ Log money received</button>
	{/if}
</div>
{#if form?.incomeError}<p class="error">{form.incomeError}</p>{/if}

{#if addingExtra}
	<form method="POST" action="?/addExtra" use:enhance={extraDone} class="card stack extra-form">
		{#if form?.extraError}<p class="error">{form.extraError}</p>{/if}
		<p class="muted small-text">For money that came in off-schedule: a bonus, a side job, tips, or a late or partial payment.</p>
		<div class="grid-2">
			<label>
				Amount ($)
				<input name="amount" inputmode="decimal" placeholder="0.00" required />
			</label>
			<label>Date received <input type="date" name="date" value={extraDefaultDate} required /></label>
			<label>
				From
				<select name="income_id">
					<option value="">Something else</option>
					{#each data.sources as src}<option value={src.id}>{src.name}</option>{/each}
				</select>
			</label>
			<label>Note <input name="note" placeholder="e.g. Back child support for March" autocomplete="off" /></label>
		</div>
		<div class="row">
			<button class="btn primary">Add</button>
			<button type="button" class="btn" onclick={() => (addingExtra = false)}>Cancel</button>
		</div>
	</form>
{/if}

{#if !hasIncome}
	<p class="muted hint">Tip: <a href="/income">add your income</a> to see what's left over each month.</p>
{:else}
	<ul class="card list due">
		{#each data.incomeItems as item (item.income.id + item.date)}
			{@const late = !item.received && item.date < today}
			<li>
				<span class="dot" style="background: var(--good)"></span>
				<div class="info">
					<a class="name" href="/income">💵 {item.income.name}</a>
					<span class="meta">
						{shortDate(item.date)}
						{#if late}<span class="pill bad">Not received</span>{/if}
						{#if item.income.kind === 'variable' && !item.received}<span class="pill">Estimate</span>{/if}
						{#if item.received && item.received.amount_cents !== (item.income.estimate_cents ?? item.income.amount_cents)}
							{@const diff = item.received.amount_cents - (item.income.estimate_cents ?? item.income.amount_cents)}
							<span class="pill" class:bad={diff < 0} class:goodpill={diff > 0}>
								{diff > 0 ? '+' : '−'}{money(Math.abs(diff))} vs expected
							</span>
						{/if}
					</span>
				</div>

				{#if item.received}
					<span class="num amount good">{money(item.received.amount_cents)}</span>
					<form method="POST" action="?/unreceive" use:enhance>
						<input type="hidden" name="income_id" value={item.income.id} />
						<input type="hidden" name="date" value={item.date} />
						<button class="btn small paid-btn" title="Mark as not received">✓ Got it</button>
					</form>
				{:else}
					<form method="POST" action="?/receive" use:enhance class="payform">
						<input type="hidden" name="income_id" value={item.income.id} />
						<input type="hidden" name="date" value={item.date} />
						{#if item.income.kind === 'variable'}
							<input
								class="amt-input num"
								name="amount"
								inputmode="decimal"
								value={centsToInput(item.income.estimate_cents ?? item.income.amount_cents)}
								aria-label="Amount received"
							/>
						{:else}
							<span class="num amount">{money(item.income.estimate_cents ?? item.income.amount_cents)}</span>
						{/if}
						<button class="btn small primary">Got it</button>
					</form>
				{/if}
			</li>
		{/each}
		{#each data.extras as r (r.id)}
			<li class="paid-extra">
				<span class="dot" style="background: var(--good)"></span>
				<div class="info">
					<span class="name plain">➕ {r.income_name ?? r.note}</span>
					<span class="meta">
						{shortDate(r.received_date)}
						{#if r.income_name && r.note}· {r.note}{/if}
						<span class="pill">Extra</span>
					</span>
				</div>
				<span class="num amount good">{money(r.amount_cents)}</span>
				<form method="POST" action="?/deleteExtra" use:enhance>
					<input type="hidden" name="id" value={r.id} />
					<button
						class="btn small"
						title="Remove"
						aria-label="Remove"
						onclick={(e) => !confirm('Remove this entry?') && e.preventDefault()}>✕</button
					>
				</form>
			</li>
		{/each}
	</ul>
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

	.money {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin-top: 0.75rem;
		padding: 0.7rem 1rem;
		border-radius: 12px;
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	.mstat {
		display: grid;
		gap: 0.1rem;
	}

	.mstat span {
		font-size: 0.75rem;
		font-weight: 600;
	}

	.mstat strong {
		font-size: 1.05rem;
	}

	.review-banner {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 1rem;
		padding: 0.75rem 1rem;
		font-weight: 600;
		text-decoration: none;
		color: var(--text);
		border-color: var(--accent);
	}

	.stat small {
		font-size: 0.75rem;
	}

	.section-head {
		margin-top: 1.5rem;
	}

	.section-head h2 {
		margin: 0;
	}

	.extra-form {
		margin-top: 0.75rem;
	}

	.small-text {
		font-size: 0.85rem;
		margin: 0;
	}

	.name.plain {
		color: var(--text);
	}

	.pill.goodpill {
		color: var(--good);
		background: color-mix(in srgb, var(--good) 12%, transparent);
	}

	.hint {
		margin-top: 1.5rem;
		font-size: 0.9rem;
	}
</style>
