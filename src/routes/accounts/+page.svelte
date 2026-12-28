<script lang="ts">
	import { enhance } from '$app/forms';
	import { money } from '$lib/money';
	import { monthlyInterest, shortDate } from '$lib/schedule';

	let { data, form } = $props();
	let busy = $state(false);
	let editing = $state<string | null>(null);
	let editingRule = $state<string | null>(null);

	const working = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
	const closeAfter = (close: () => void) => () => async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		if (result.type === 'success') close();
	};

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

	const pct = (bp: number) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
	const accountById = $derived(new Map(data.accounts.map((a) => [a.id, a])));
	const targetLabel = (t: string) => {
		const [kind, id] = t.split(':');
		if (kind === 'bill') return `🧾 ${data.bills.find((b) => b.id === Number(id))?.name ?? 'a bill (deleted)'}`;
		if (kind === 'income') return `💵 ${data.income.find((i) => i.id === Number(id))?.name ?? 'income (deleted)'}`;
		return 'Ignore';
	};
</script>

<div class="row head">
	<h1>Accounts</h1>
	<span class="spacer"></span>
	{#if data.status.linked}
		<form method="POST" action="?/sync" use:enhance={working}>
			<button class="btn primary" disabled={busy}>{busy ? 'Syncing…' : 'Sync now'}</button>
		</form>
	{/if}
</div>

{#if form?.message}<p class="notice">{form.message}</p>{/if}
{#if data.status.linked}
	<p class="muted status">
		Last synced {ago(data.status.lastSync)}.
		{#if data.status.lastError}<span class="bad">{data.status.lastError}</span>{/if}
	</p>
	{#if form?.syncError}<p class="error">{form.syncError}</p>{/if}
	{#each data.status.warnings as w}<p class="warn">⚠️ SimpleFIN: {w}</p>{/each}
{/if}

{#if data.worth.groups.length > 0}
	<section class="worth">
		<div class="card stat">
			<span class="muted">Total assets</span>
			<strong class="num">{money(data.worth.assets)}</strong>
			<small class="muted">All checking, savings and other accounts</small>
		</div>
		<div class="card stat">
			<span class="muted">Selected accounts</span>
			<strong class="num">{money(data.worth.selectedAssets)}</strong>
			<small class="muted">Only the ones ticked ✓ below</small>
		</div>
		<div class="card stat">
			<span class="muted">Total debt</span>
			<strong class="num" class:bad={data.worth.debt > 0}>{money(data.worth.debt)}</strong>
			<small class="muted">Credit cards and loans{#if data.worth.selectedDebt !== data.worth.debt} · {money(data.worth.selectedDebt)} ticked{/if}</small>
		</div>
		<div class="card stat">
			<span class="muted">Net worth</span>
			<strong class="num" class:good={data.worth.total >= 0} class:bad={data.worth.total < 0}>{money(data.worth.total)}</strong>
			<small class="muted">Assets minus debt · ticked only: {money(data.worth.practical)}</small>
		</div>
	</section>

	{#each data.worth.groups as g (g.name)}
		<div class="row group-head">
			<h2>{g.name === 'Entered by hand' ? '✍️' : '🏦'} {g.name}</h2>
			<span class="spacer"></span>
			<span class="num muted">{money(g.total)}</span>
		</div>
		<ul class="card list items">
			{#each g.items as it (it.kind + it.id)}
				{@const acct = it.kind === 'account' ? accountById.get(it.id) : undefined}
				{@const interest = it.rate_bp ? monthlyInterest(Math.abs(it.value_cents), it.rate_bp) : 0}
				<li>
					<div class="line">
						<form method="POST" action="?/practical" use:enhance class="tick">
							<input type="hidden" name="id" value={it.id} />
							<input type="hidden" name="kind" value={it.kind} />
							<input type="hidden" name="on" value={it.practical ? '0' : '1'} />
							<button
								class="check-btn"
								class:on={it.practical}
								title={it.practical ? 'Included in the selected totals' : 'Not included in the selected totals'}
								aria-label="Include {it.name} in the selected totals"
								aria-pressed={it.practical}>{it.practical ? '✓' : ''}</button
							>
						</form>
						<div class="info">
							<span class="name">{it.role === 'debt' ? '💳' : '💰'} {it.name}</span>
							<span class="meta">
								{#if it.original}{it.original} ·{/if}
								{#if it.rate_bp !== null}
									{pct(it.rate_bp)} {it.role === 'debt' ? 'APR' : 'APY'}
									{#if interest}· ~{money(interest)}/mo {it.role === 'debt' ? 'interest' : 'earned'}{/if} ·
								{/if}
								{#if it.as_of}as of {shortDate(it.as_of)}{/if}
							</span>
							{#if it.note}<span class="note">📝 {it.note}</span>{/if}
						</div>
						<strong class="num amount" class:bad={it.value_cents < 0}>{money(it.value_cents)}</strong>
						<button class="btn small" onclick={() => (editing = editing === it.kind + it.id ? null : it.kind + it.id)}>
							{editing === it.kind + it.id ? 'Close' : 'Edit'}
						</button>
					</div>

					{#if editing === it.kind + it.id}
						<form
							method="POST"
							action="?/details"
							use:enhance={closeAfter(() => (editing = null))}
							class="stack details"
						>
							{#if form?.detailsError && form.id === it.id}<p class="error">{form.detailsError}</p>{/if}
							<input type="hidden" name="id" value={it.id} />
							<input type="hidden" name="kind" value={it.kind} />
							<div class="grid-2">
								{#if acct}
									<label>
										Nickname
										<input name="nickname" value={acct.nickname} placeholder={acct.name} maxlength="60" autocomplete="off" />
									</label>
								{/if}
								<label>
									{it.role === 'debt' ? 'Interest rate (APR %)' : 'Interest rate (APY %)'}
									<input name="rate" inputmode="decimal" value={it.rate_bp !== null ? it.rate_bp / 100 : ''} placeholder="e.g. {it.role === 'debt' ? '24.99' : '4.25'}" />
								</label>
							</div>
							<label>
								Notes
								<textarea name="note" rows="3" placeholder="Account number ending, login site, promo rate ends, anything">{it.note}</textarea>
							</label>
							<label class="check"><input type="checkbox" name="practical" checked={it.practical} /> Include in the selected totals</label>
							<div class="row">
								<button class="btn primary small">Save</button>
								{#if it.kind === 'bill'}<a class="btn small" href="/bills/{it.id}">Edit bill</a>{/if}
							</div>
						</form>
						{#if acct}
							<form method="POST" action="?/role" use:enhance class="role">
								<input type="hidden" name="id" value={acct.id} />
								<label>
									What is this account?
									<select
										name="use"
										value={acct.role === 'debt' ? `debt:${acct.bill_id ?? ''}` : acct.role}
										onchange={(e) => e.currentTarget.form?.requestSubmit()}
									>
										<option value="cash">Checking / savings: watch for bill payments and income</option>
										<optgroup label="Credit card or loan: keep this bill's balance updated">
											{#each data.bills.filter((b) => b.balance) as b}<option value="debt:{b.id}">💳 {b.name}</option>{/each}
										</optgroup>
										<option value="debt:">Credit card or loan (not linked to a bill)</option>
										<option value="ignore">Ignore this account (not in net worth)</option>
									</select>
								</label>
							</form>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/each}

	{#if data.accounts.some((a) => a.role === 'ignore')}
		<details class="more">
			<summary>Ignored accounts ({data.accounts.filter((a) => a.role === 'ignore').length})</summary>
			<ul class="card list items">
				{#each data.accounts.filter((a) => a.role === 'ignore') as a (a.id)}
					<li>
						<div class="line">
							<div class="info">
								<span class="name">{a.nickname || a.name}</span>
								<span class="meta">{a.org}</span>
							</div>
							<strong class="num">{money(a.balance_cents)}</strong>
							<form method="POST" action="?/role" use:enhance>
								<input type="hidden" name="id" value={a.id} />
								<input type="hidden" name="use" value={a.balance_cents < 0 ? 'debt:' : 'cash'} />
								<button class="btn small">Stop ignoring</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/if}

{#if !data.status.linked}
	<section class="card stack link">
		<h2>Link your banks and cards</h2>
		<p>
			Budget uses <strong>SimpleFIN Bridge</strong> to read balances and transactions. It's read-only: nothing here can
			move money.
		</p>
		<ol class="steps">
			<li>On the SimpleFIN Bridge site, connect your banks and credit cards.</li>
			<li>Make a new <strong>setup token</strong> there and copy it.</li>
			<li>Paste it below. Each token works once; if linking fails, make a fresh one.</li>
		</ol>
		<form method="POST" action="?/link" use:enhance={working} class="stack">
			{#if form?.linkError}<p class="error">{form.linkError}</p>{/if}
			<label>
				Setup token
				<textarea name="token" rows="3" autocomplete="off" spellcheck="false"></textarea>
			</label>
			<div class="row"><button class="btn primary" disabled={busy}>{busy ? 'Linking…' : 'Link'}</button></div>
		</form>
		<p class="muted small-text">
			The link is saved only in this app's data file on this computer. It syncs every 6 hours while the app is running.
		</p>
	</section>
{/if}

{#if data.rules.length > 0}
	<h2>Automatic rules</h2>
	<p class="muted small-text">
		A transaction whose description contains the text is handled automatically. Shorter text matches more, e.g.
		<em>ahs hospital cor payroll</em> matches every paycheck however the bank ends the line.
	</p>
	{#if form?.ruleError}<p class="error">{form.ruleError}</p>{/if}
	<ul class="card list items">
		{#each data.rules as r (r.pattern)}
			<li>
				{#if editingRule === r.pattern}
					<form method="POST" action="?/rule" use:enhance={closeAfter(() => (editingRule = null))} class="stack details">
						<input type="hidden" name="old" value={r.pattern} />
						<label>When the description contains <input name="text" value={r.pattern} autocomplete="off" /></label>
						<label>
							Treat it as
							<select name="target" value={r.target}>
								<optgroup label="A bill payment">
									{#each data.bills as b}<option value="bill:{b.id}">🧾 {b.name}</option>{/each}
								</optgroup>
								<optgroup label="Income">
									{#each data.income as i}<option value="income:{i.id}">💵 {i.name}</option>{/each}
								</optgroup>
								<option value="ignore">Ignore</option>
							</select>
						</label>
						<div class="row">
							<button class="btn primary small">Save</button>
							<button type="button" class="btn small" onclick={() => (editingRule = null)}>Cancel</button>
						</div>
					</form>
				{:else}
					<div class="line">
						<div class="info">
							<span class="name rule">“{r.pattern}”</span>
							<span class="meta">→ {targetLabel(r.target)}</span>
						</div>
						<button class="btn small" onclick={() => (editingRule = r.pattern)}>Edit</button>
						<form method="POST" action="?/deleteRule" use:enhance>
							<input type="hidden" name="pattern" value={r.pattern} />
							<button class="btn small" aria-label="Delete rule">✕</button>
						</form>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if data.status.linked}
	<form method="POST" action="?/unlink" use:enhance class="unlink">
		<button
			class="btn danger small"
			onclick={(e) =>
				!confirm('Disconnect SimpleFIN? Downloaded transactions and account notes are removed; your bills, income and payments stay.') &&
				e.preventDefault()}>Disconnect SimpleFIN</button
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

	.status {
		font-size: 0.85rem;
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.warn {
		font-size: 0.85rem;
		margin: 0.25rem 0;
	}

	.worth {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.75rem;
	}

	@media (max-width: 640px) {
		.worth {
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
		font-size: 1.4rem;
	}

	.stat small {
		font-size: 0.75rem;
	}

	.group-head {
		margin-top: 1.25rem;
	}

	.group-head h2 {
		margin: 0 0 0.5rem;
		font-size: 1rem;
	}

	.items {
		padding: 0 0.75rem;
	}

	.items li {
		padding: 0.7rem 0;
		display: grid;
		gap: 0.5rem;
	}

	.line {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}

	.info {
		flex: 1;
		display: grid;
		min-width: 0;
	}

	.name {
		font-weight: 600;
	}

	.name.rule {
		font-family: ui-monospace, monospace;
		font-size: 0.9rem;
	}

	.meta {
		font-size: 0.78rem;
		color: var(--muted);
	}

	.note {
		font-size: 0.8rem;
		color: var(--muted);
		white-space: pre-wrap;
	}

	.amount {
		white-space: nowrap;
	}

	.check-btn {
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 6px;
		border: 1.5px solid var(--border);
		background: var(--surface);
		color: white;
		font-weight: 800;
		cursor: pointer;
		padding: 0;
		line-height: 1;
	}

	.check-btn.on {
		background: var(--accent);
		border-color: var(--accent);
	}

	.details,
	.role {
		padding: 0.75rem;
		border-radius: 10px;
		background: var(--surface-2);
	}

	.role select {
		width: 100%;
	}

	.steps {
		margin: 0;
		padding-left: 1.25rem;
		display: grid;
		gap: 0.3rem;
	}

	textarea[name='token'] {
		font-family: ui-monospace, monospace;
		font-size: 0.8rem;
	}

	.link {
		margin-top: 1.25rem;
	}

	.small-text {
		font-size: 0.8rem;
	}

	.more {
		margin-top: 1.25rem;
	}

	.more summary {
		cursor: pointer;
		font-weight: 700;
		margin-bottom: 0.5rem;
	}

	.unlink {
		margin-top: 2rem;
	}
</style>
