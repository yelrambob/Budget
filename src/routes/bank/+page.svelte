<script lang="ts">
	import { enhance } from '$app/forms';
	import { money } from '$lib/money';
	import { shortDate } from '$lib/schedule';

	let { data, form } = $props();
	let busy = $state(false);
	let renaming = $state<string | null>(null);
	const renamed = () =>
		async ({ update }: { update: () => Promise<void> }) => {
			await update();
			renaming = null;
		};

	const billName = (id: number | null) => data.bills.find((b) => b.id === id)?.name ?? 'a bill';
	const incomeName = (id: number | null) => data.income.find((i) => i.id === id)?.name ?? 'income';

	function ago(iso: string | null) {
		if (!iso) return 'never';
		const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
		if (mins < 2) return 'just now';
		if (mins < 60) return `${mins} minutes ago`;
		const h = Math.round(mins / 60);
		if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
		const d = Math.round(h / 24);
		return `${d} day${d === 1 ? '' : 's'} ago`;
	}

	const working = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};

	const accountUse = (a: (typeof data.accounts)[number]) =>
		a.role === 'debt' ? `debt:${a.bill_id ?? ''}` : a.role;
</script>

{#snippet assignForm(tx: (typeof data.review)[number])}
	<form method="POST" action="?/assign" use:enhance class="assign">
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
		<label class="check small-text"><input type="checkbox" name="remember" checked /> Always do this for ones like it</label>
		<button class="btn small primary">OK</button>
	</form>
{/snippet}

{#snippet txLine(tx: (typeof data.review)[number])}
	<div class="txline">
		<div class="info">
			<span class="desc">{tx.description || '(no description)'}</span>
			<span class="meta">{shortDate(tx.posted)} · {tx.account_name}</span>
		</div>
		<strong class="num" class:good={tx.amount_cents > 0}>
			{tx.amount_cents > 0 ? '+' : '−'}{money(Math.abs(tx.amount_cents))}
		</strong>
	</div>
{/snippet}

<div class="row head">
	<h1>Bank</h1>
	<span class="spacer"></span>
	{#if data.status.linked}
		<form method="POST" action="?/sync" use:enhance={working}>
			<button class="btn primary" disabled={busy}>{busy ? 'Syncing…' : 'Sync now'}</button>
		</form>
	{/if}
</div>

{#if form?.message}<p class="notice">{form.message}</p>{/if}

{#if !data.status.linked}
	<section class="card stack">
		<h2>Link your banks and cards</h2>
		<p>
			Budget uses <strong>SimpleFIN Bridge</strong> to read balances and transactions. It's read-only: nothing here can
			move money.
		</p>
		<ol class="steps">
			<li>On the SimpleFIN Bridge site, connect your banks and credit cards.</li>
			<li>Make a new <strong>setup token</strong> there (under Apps / “New connection”) and copy it.</li>
			<li>Paste it below. Each token works once; if linking fails, make a fresh one.</li>
		</ol>
		<form method="POST" action="?/link" use:enhance={working} class="stack">
			{#if form?.linkError}<p class="error">{form.linkError}</p>{/if}
			<label>
				Setup token
				<textarea name="token" rows="3" autocomplete="off" spellcheck="false" placeholder="aHR0cHM6Ly9iZXRhLWJyaWRnZS5zaW1wbGVmaW4ub3Jn…"
				></textarea>
			</label>
			<div class="row"><button class="btn primary" disabled={busy}>{busy ? 'Linking…' : 'Link'}</button></div>
		</form>
		<p class="muted small-text">
			The link is saved only in this app's data file on this computer. Payments are matched to your bills, deposits to
			your income, and card and loan balances are kept up to date. It syncs every 6 hours while the app is running.
		</p>
	</section>
{:else}
	<p class="muted status">
		Last synced {ago(data.status.lastSync)}.
		{#if data.status.lastError}<span class="bad">{data.status.lastError}</span>{/if}
	</p>
	{#if form?.syncError}<p class="error">{form.syncError}</p>{/if}
	{#each data.status.warnings as w}<p class="warn">⚠️ SimpleFIN: {w}</p>{/each}

	<h2>To check {#if data.review.length}<span class="count">{data.review.length}</span>{/if}</h2>
	{#if form?.reviewError}<p class="error">{form.reviewError}</p>{/if}
	{#if data.review.length === 0}
		<p class="muted">Nothing to check. Transactions that look like your bills or income show up here.</p>
	{:else}
		<p class="muted small-text">These look like bills or income. Check the guess and press OK.</p>
		<ul class="card list txs">
			{#each data.review as tx (tx.account_id + tx.id)}
				<li>
					{@render txLine(tx)}
					{@render assignForm(tx)}
				</li>
			{/each}
		</ul>
	{/if}

	<h2>Accounts</h2>
	{#if data.accounts.length === 0}
		<p class="muted">No accounts yet. Connect some on the SimpleFIN Bridge site, then press Sync now.</p>
	{:else}
		<ul class="card list accounts">
			{#each data.accounts as a (a.id)}
				<li>
					{#if renaming === a.id}
						<form method="POST" action="?/rename" use:enhance={renamed} class="row rename">
							<input type="hidden" name="id" value={a.id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input name="nickname" value={a.nickname} placeholder={a.name} maxlength="60" autocomplete="off" autofocus aria-label="Nickname" />
							<button class="btn small primary">Save</button>
							<button type="button" class="btn small" onclick={() => (renaming = null)}>Cancel</button>
						</form>
						<p class="muted small-text">Leave it blank to use the bank's name ({a.name}).</p>
					{:else}
						<div class="txline">
							<div class="info">
								<span class="desc acct-name">
									{a.nickname || a.name}
									<button class="linkish" onclick={() => (renaming = a.id)} title="Give it a nickname" aria-label="Rename {a.nickname || a.name}">✎</button>
								</span>
								<span class="meta">
									{[a.nickname ? a.name : '', a.org, a.balance_date ? `as of ${shortDate(a.balance_date)}` : '']
										.filter(Boolean)
										.join(' · ')}
								</span>
							</div>
							<strong class="num">{money(a.balance_cents)}</strong>
						</div>
					{/if}
					<form method="POST" action="?/account" use:enhance>
						<input type="hidden" name="id" value={a.id} />
						<select name="use" value={accountUse(a)} onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label="How to use this account">
							<option value="cash">Checking / savings: watch for bill payments and income</option>
							<optgroup label="Credit card or loan: keep this bill's balance updated">
								{#each data.bills.filter((b) => b.balance) as b}<option value="debt:{b.id}">💳 {b.name}</option>{/each}
							</optgroup>
							<option value="debt:">Credit card or loan (not linked to a bill)</option>
							<option value="ignore">Ignore this account</option>
						</select>
					</form>
					{#if a.role === 'debt' && !a.bill_id}
						<p class="muted small-text">
							To keep a balance updated, add this card or loan under Bills with <strong>Track the balance I owe</strong> on,
							then pick it here.
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if data.other.length > 0}
		<details class="more">
			<summary>Other activity ({data.other.length})</summary>
			<p class="muted small-text">Everything else: shopping, transfers and so on. Assign any that are bills or income.</p>
			<ul class="card list txs">
				{#each data.other as tx (tx.account_id + tx.id)}
					<li>
						{@render txLine(tx)}
						{@render assignForm(tx)}
					</li>
				{/each}
			</ul>
		</details>
	{/if}

	{#if data.handled.length > 0}
		<details class="more">
			<summary>Recently handled ({data.handled.length})</summary>
			<ul class="card list txs">
				{#each data.handled as tx (tx.account_id + tx.id)}
					<li>
						{@render txLine(tx)}
						<div class="row handled">
							<span class="small-text">
								{#if tx.status === 'ignored'}
									<span class="muted">Ignored{tx.note ? `: ${tx.note}` : ''}</span>
								{:else if tx.bill_id}
									✓ Paid {billName(tx.bill_id)}{tx.due_date ? ` (due ${shortDate(tx.due_date)})` : ''}{tx.note ? ` · ${tx.note}` : ''}
								{:else}
									✓ {incomeName(tx.income_id)}{tx.due_date ? ` (expected ${shortDate(tx.due_date)})` : ''}{tx.note ? ` · ${tx.note}` : ''}
								{/if}
							</span>
							<span class="spacer"></span>
							<form method="POST" action="?/undo" use:enhance>
								<input type="hidden" name="account_id" value={tx.account_id} />
								<input type="hidden" name="id" value={tx.id} />
								<button class="btn small" title="Undo, and stop doing this automatically">Undo</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		</details>
	{/if}

	<form method="POST" action="?/unlink" use:enhance class="unlink">
		<button
			class="btn danger small"
			onclick={(e) => !confirm('Disconnect SimpleFIN? Downloaded transactions are removed; your bills, income and payments stay.') && e.preventDefault()}
			>Disconnect SimpleFIN</button
		>
	</form>
{/if}

<style>
	.head h1 {
		margin: 0;
	}

	.head {
		margin-bottom: 0.75rem;
	}

	.notice {
		padding: 0.6rem 0.8rem;
		border-radius: 10px;
		background: color-mix(in srgb, var(--good) 12%, transparent);
		color: var(--good);
		font-weight: 600;
	}

	.warn {
		font-size: 0.85rem;
		margin: 0.25rem 0;
	}

	.status {
		font-size: 0.85rem;
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.steps {
		margin: 0;
		padding-left: 1.25rem;
		display: grid;
		gap: 0.3rem;
	}

	textarea {
		font-family: ui-monospace, monospace;
		font-size: 0.8rem;
	}

	.small-text {
		font-size: 0.8rem;
		margin: 0;
	}

	.count {
		font-size: 0.8rem;
		background: var(--accent);
		color: white;
		border-radius: 999px;
		padding: 0.05rem 0.5rem;
		vertical-align: middle;
	}

	.txs,
	.accounts {
		padding: 0 0.75rem;
	}

	.txs li,
	.accounts li {
		display: grid;
		gap: 0.45rem;
		padding: 0.75rem 0;
	}

	.txline {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.info {
		flex: 1;
		display: grid;
		min-width: 0;
	}

	.desc {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: 0.8rem;
		color: var(--muted);
	}

	.assign {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.assign select,
	.accounts select {
		flex: 1;
		min-width: 12rem;
		width: 100%;
	}

	.assign select {
		width: auto;
	}

	.more {
		margin-top: 1.5rem;
	}

	.more summary {
		cursor: pointer;
		font-weight: 700;
		margin-bottom: 0.5rem;
	}

	.acct-name {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}

	.linkish {
		all: unset;
		cursor: pointer;
		color: var(--muted);
		font-weight: normal;
		font-size: 0.9rem;
	}

	.linkish:hover {
		color: var(--accent);
	}

	.rename input[name='nickname'] {
		flex: 1;
		min-width: 10rem;
	}

	.handled {
		align-items: center;
	}

	.unlink {
		margin-top: 2rem;
	}
</style>
