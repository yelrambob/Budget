<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { money } from '$lib/money';
	import { shortDate } from '$lib/schedule';

	let { data, form } = $props();
	type Tx = (typeof data.list.rows)[number];

	let noteFor = $state<string | null>(null);
	let assigning = $state<string | null>(null);
	const key = (t: Tx) => `${t.account_id}|${t.id}`;

	const billName = (id: number | null) => data.bills.find((b) => b.id === id)?.name ?? 'a bill';
	const incomeName = (id: number | null) => data.income.find((i) => i.id === id)?.name ?? 'income';
	const filtered = $derived(!!(data.filter.account || data.filter.q || data.filter.show !== 'all'));

	function setParam(name: string, value: string) {
		const u = new URL(page.url);
		if (value) u.searchParams.set(name, value);
		else u.searchParams.delete(name);
		u.searchParams.delete('limit');
		goto(u, { keepFocus: true, noScroll: true, replaceState: true });
	}
	let searchTimer: ReturnType<typeof setTimeout>;
	const search = (v: string) => {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => setParam('q', v), 300);
	};
	const moreHref = $derived.by(() => {
		const u = new URL(page.url);
		u.searchParams.set('limit', String((data.filter.limit ?? 200) + 300));
		return u.pathname + u.search;
	});

	const closeAfter = (close: () => void) => () => async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		if (result.type === 'success') close();
	};
</script>

{#snippet assignForm(tx: Tx)}
	<form method="POST" action="?/assign" use:enhance={closeAfter(() => (assigning = null))} class="assign">
		<input type="hidden" name="account_id" value={tx.account_id} />
		<input type="hidden" name="id" value={tx.id} />
		<select name="target" value={tx.suggestion ?? ''} aria-label="What is this?">
			<option value="" disabled>What is this?</option>
			{#if tx.amount_cents < 0}
				<optgroup label="A bill payment">
					{#each data.bills as b}<option value="bill:{b.id}">🧾 {b.name}</option>{/each}
				</optgroup>
			{:else}
				<optgroup label="Income">
					{#each data.income as i}<option value="income:{i.id}">💵 {i.name}</option>{/each}
				</optgroup>
			{/if}
			<option value="ignore">Not a bill or income (ignore)</option>
		</select>
		<div class="remember">
			<label class="check small-text"><input type="checkbox" name="remember" checked /> Always, for descriptions containing</label>
			<input class="rule-text" name="rule_text" value={tx.rule_text} aria-label="Match text" autocomplete="off" />
		</div>
		<button class="btn small primary">OK</button>
	</form>
{/snippet}

{#snippet row(tx: Tx, inReview: boolean)}
	<li>
		<div class="txline">
			<div class="info">
				<span class="desc">{tx.description || '(no description)'}</span>
				<span class="meta">
					{shortDate(tx.posted)} · {tx.account_name}
					{#if tx.status === 'matched' && tx.bill_id}
						<span class="pill goodpill">✓ {billName(tx.bill_id)}</span>
					{:else if tx.status === 'matched' && tx.income_id}
						<span class="pill goodpill">✓ {incomeName(tx.income_id)}</span>
					{:else if tx.status === 'ignored'}
						<span class="pill">Ignored</span>
					{:else if tx.status === 'new' && !inReview}
						<span class="pill accentpill">To check</span>
					{/if}
					{#if tx.note}<span class="sys">{tx.note}</span>{/if}
				</span>
				{#if tx.memo && noteFor !== key(tx)}<span class="memo">📝 {tx.memo}</span>{/if}
			</div>
			<div class="amt">
				<strong class="num" class:good={tx.amount_cents > 0}>
					{tx.amount_cents > 0 ? '+' : '−'}{money(Math.abs(tx.amount_cents))}
				</strong>
				{#if tx.balance_after !== null}<span class="num bal">{money(tx.balance_after)}</span>{/if}
			</div>
		</div>

		{#if inReview}
			{@render assignForm(tx)}
		{:else if assigning === key(tx)}
			{@render assignForm(tx)}
		{/if}

		{#if noteFor === key(tx)}
			<form method="POST" action="?/memo" use:enhance={closeAfter(() => (noteFor = null))} class="row memo-form">
				<input type="hidden" name="account_id" value={tx.account_id} />
				<input type="hidden" name="id" value={tx.id} />
				<!-- svelte-ignore a11y_autofocus -->
				<input name="memo" value={tx.memo} placeholder="Add a note" maxlength="500" autocomplete="off" autofocus />
				<button class="btn small primary">Save</button>
				<button type="button" class="btn small" onclick={() => (noteFor = null)}>Cancel</button>
			</form>
		{/if}

		<div class="actions">
			<button class="linkish" onclick={() => (noteFor = noteFor === key(tx) ? null : key(tx))}>
				📝 {tx.memo ? 'Edit note' : 'Note'}
			</button>
			{#if !inReview}
				{#if tx.status === 'matched' || tx.status === 'ignored'}
					<form method="POST" action="?/undo" use:enhance>
						<input type="hidden" name="account_id" value={tx.account_id} />
						<input type="hidden" name="id" value={tx.id} />
						<button class="linkish" title="Undo, and stop doing this automatically">↩ Undo</button>
					</form>
				{:else}
					<button class="linkish" onclick={() => (assigning = assigning === key(tx) ? null : key(tx))}>
						🏷️ {assigning === key(tx) ? 'Cancel' : 'Mark as bill / income'}
					</button>
				{/if}
			{/if}
		</div>
	</li>
{/snippet}

<h1>Activity</h1>

{#if !data.status.linked && data.list.total === 0}
	<div class="card empty">
		<p>Link your banks and cards on the Accounts page to see every transaction here.</p>
		<a class="btn primary" href="/accounts">Go to Accounts</a>
	</div>
{:else}
	{#if form?.error}<p class="error">{form.error}</p>{/if}

	{#if data.review.length > 0 && !filtered}
		<h2>To check <span class="count">{data.review.length}</span></h2>
		<p class="muted small-text">These look like bills or income. Check the guess and press OK.</p>
		<ul class="card list txs">
			{#each data.review as tx (key(tx))}{@render row(tx, true)}{/each}
		</ul>
	{/if}

	<h2>All transactions</h2>
	<div class="filters">
		<input
			type="search"
			placeholder="Search description, note or amount"
			value={data.filter.q ?? ''}
			oninput={(e) => search(e.currentTarget.value)}
			aria-label="Search"
		/>
		<select value={data.filter.account ?? ''} onchange={(e) => setParam('account', e.currentTarget.value)} aria-label="Account">
			<option value="">All accounts</option>
			{#each data.accounts as a}<option value={a.id}>{a.name}{a.org ? ` (${a.org})` : ''}</option>{/each}
		</select>
		<select value={data.filter.show} onchange={(e) => setParam('show', e.currentTarget.value === 'all' ? '' : e.currentTarget.value)} aria-label="Show">
			<option value="all">Everything</option>
			<option value="check">To check</option>
			<option value="bills">Bill payments</option>
			<option value="income">Income</option>
			<option value="other">Other spending &amp; transfers</option>
			<option value="ignored">Ignored</option>
		</select>
	</div>
	<p class="muted small-text">
		{data.list.total} transaction{data.list.total === 1 ? '' : 's'}{#if data.filter.account}
			· the right-hand column is the account's balance after each one (pending transactions aren't included){/if}
	</p>

	{#if data.list.rows.length === 0}
		<p class="muted">Nothing matches.</p>
	{:else}
		<ul class="card list txs">
			{#each data.list.rows as tx (key(tx))}{@render row(tx, false)}{/each}
		</ul>
		{#if data.list.more}
			<div class="row center"><a class="btn" href={moreHref} data-sveltekit-noscroll>Show more</a></div>
		{/if}
	{/if}
{/if}

<style>
	h1 {
		margin-top: 0;
	}

	.small-text {
		font-size: 0.8rem;
	}

	.count {
		font-size: 0.8rem;
		background: var(--accent);
		color: white;
		border-radius: 999px;
		padding: 0.05rem 0.5rem;
		vertical-align: middle;
	}

	.filters {
		display: grid;
		grid-template-columns: 2fr 1fr 1fr;
		gap: 0.5rem;
	}

	@media (max-width: 640px) {
		.filters {
			grid-template-columns: 1fr 1fr;
		}

		.filters input {
			grid-column: 1 / -1;
		}
	}

	.txs {
		padding: 0 0.75rem;
	}

	.txs li {
		display: grid;
		gap: 0.4rem;
		padding: 0.7rem 0;
	}

	.txline {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.info {
		flex: 1;
		display: grid;
		min-width: 0;
		gap: 0.1rem;
	}

	.desc {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: 0.78rem;
		color: var(--muted);
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
	}

	.sys {
		font-style: italic;
	}

	.memo {
		font-size: 0.82rem;
	}

	.amt {
		display: grid;
		justify-items: end;
		white-space: nowrap;
	}

	.bal {
		font-size: 0.75rem;
		color: var(--muted);
	}

	.pill.goodpill {
		color: var(--good);
		background: color-mix(in srgb, var(--good) 12%, transparent);
	}

	.pill.accentpill {
		color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}

	.actions {
		display: flex;
		gap: 1rem;
		font-size: 0.78rem;
	}

	.linkish {
		all: unset;
		cursor: pointer;
		color: var(--muted);
	}

	.linkish:hover {
		color: var(--accent);
	}

	.assign {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.6rem;
		border-radius: 10px;
		background: var(--surface-2);
	}

	.assign select {
		flex: 1;
		min-width: 12rem;
	}

	.remember {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		flex: 1 1 100%;
	}

	.rule-text {
		flex: 1;
		min-width: 10rem;
		font-family: ui-monospace, monospace;
		font-size: 0.8rem;
		padding: 0.3rem 0.5rem;
	}

	.memo-form input[name='memo'] {
		flex: 1;
	}

	.center {
		justify-content: center;
		margin-top: 1rem;
	}
</style>
