<script lang="ts">
	import { enhance } from '$app/forms';
	import { money, centsToInput } from '$lib/money';
	import { INCOME_FREQUENCIES, monthlyEquivalent, todayISO, type IncomeFrequency } from '$lib/schedule';
	import { INCOME_PRESETS } from '$lib/presets';
	import type { Income } from '$lib/types';

	let { data, form } = $props();
	let editing = $state<number | 'new' | null>(null);

	// Fields of the form that's open (only one at a time).
	let name = $state('');
	let amount = $state('');
	let frequency = $state('biweekly');
	let startDate = $state(todayISO());
	let kind = $state<'fixed' | 'variable'>('fixed');
	let notes = $state('');
	let autoEstimate = $state(true);

	function open(i: Income | 'new') {
		editing = i === 'new' ? 'new' : i.id;
		name = i === 'new' ? '' : i.name;
		amount = i === 'new' ? '' : centsToInput(i.amount_cents);
		frequency = i === 'new' ? 'biweekly' : i.frequency;
		startDate = i === 'new' ? todayISO() : i.start_date;
		kind = i === 'new' ? 'fixed' : i.kind;
		notes = i === 'new' ? '' : i.notes;
		autoEstimate = i === 'new' ? true : !!i.auto_estimate;
	}

	function applyPreset(p: (typeof INCOME_PRESETS)[number]) {
		name = p.name;
		kind = p.kind;
		frequency = p.frequency;
		document.getElementById('income-amount')?.focus();
	}

	const monthly = $derived(
		data.income.filter((i) => i.active).reduce((s, i) => s + monthlyEquivalent(i.estimate_cents ?? i.amount_cents, i.frequency), 0)
	);
	const historyAvg = $derived(
		data.history.length ? Math.round(data.history.reduce((s, h) => s + h.total, 0) / data.history.length) : 0
	);
	const hasHistory = $derived(data.history.some((h) => h.total > 0));
	const monthName = (ym: string) => {
		const [y, m] = ym.split('-').map(Number);
		return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
	};

	const done = () =>
		async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			if (result.type === 'success') editing = null;
		};
</script>

{#snippet incomeForm(i?: Income)}
	<form method="POST" action="?/save" use:enhance={done} class="stack editform">
		{#if form?.error && (form.id ?? 'new') === (i?.id ?? 'new')}<p class="error">{form.error}</p>{/if}
		<input type="hidden" name="id" value={i?.id ?? ''} />

		{#if !i}
			<div class="presets">
				{#each INCOME_PRESETS as p}
					<button type="button" class="pill preset" class:on={name === p.name} onclick={() => applyPreset(p)}>{p.name}</button>
				{/each}
			</div>
		{/if}

		<div class="kind" role="radiogroup" aria-label="Amount">
			<label class="kind-opt" class:on={kind === 'fixed'}>
				<input type="radio" name="kind" value="fixed" bind:group={kind} />
				<strong>Same every time</strong>
				<span class="muted">e.g. court-ordered child support</span>
			</label>
			<label class="kind-opt" class:on={kind === 'variable'}>
				<input type="radio" name="kind" value="variable" bind:group={kind} />
				<strong>Changes</strong>
				<span class="muted">Enter a guess; you'll enter the real amount when it arrives</span>
			</label>
		</div>

		<div class="grid-2">
			<label>Name <input name="name" bind:value={name} placeholder="e.g. Paycheck" required autocomplete="off" /></label>
			<label>
				{kind === 'variable' ? 'Expected per payment ($)' : 'Amount ($)'}
				<input id="income-amount" name="amount" inputmode="decimal" bind:value={amount} placeholder="0.00" required />
				{#if i && kind === 'variable' && data.averages[i.id]}
					{@const a = data.averages[i.id]}
					<span class="hint-line">
						Lately about <strong class="num">{money(a.avg_cents)}</strong>
						(last {a.count}).
						<button type="button" class="linkish" onclick={() => (amount = centsToInput(a.avg_cents))}>Use this</button>
					</span>
				{/if}
			</label>
			<label>
				How often
				<select name="frequency" bind:value={frequency}>
					{#each Object.entries(INCOME_FREQUENCIES) as [value, label]}
						<option {value}>{label}</option>
					{/each}
				</select>
			</label>
			{#if frequency === 'irregular'}
				<input type="hidden" name="start_date" value={startDate} />
				<p class="muted small-text">
					It won't show up on a schedule. Use <strong>+ Log money received</strong> on the Month page each time you get some.
				</p>
			{:else}
				<label>
					{frequency === 'once' ? 'Date' : 'Next pay date'}
					<input type="date" name="start_date" bind:value={startDate} required />
				</label>
			{/if}
		</div>
		{#if kind === 'variable'}
			<label class="check">
				<input type="checkbox" name="auto_estimate" bind:checked={autoEstimate} />
				Keep the estimate updated: use the average of my last 3 payments once there are some
			</label>
		{/if}
		<label>
			Notes
			<textarea name="notes" rows="2" bind:value={notes} placeholder="Employer, deductions, anything useful"></textarea>
		</label>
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
	{#if editing !== 'new'}<button class="btn primary" onclick={() => open('new')}>+ Add income</button>{/if}
</div>

{#if data.income.length > 0}
	<div class="card totals">
		<div>
			<span class="muted">Expected per month</span>
			<strong class="num">{money(monthly)}</strong>
			<small class="muted">from the amounts below</small>
		</div>
		{#if hasHistory}
			<div>
				<span class="muted">Actually came in</span>
				<strong class="num">{money(historyAvg)}</strong>
				<small class="muted">
					avg of {data.history.map((h) => `${monthName(h.month)} ${money(h.total)}`).join(' · ')}
				</small>
			</div>
		{/if}
	</div>
{/if}

{#if editing === 'new'}
	<div class="card">{@render incomeForm()}</div>
{/if}

{#if data.income.length === 0 && editing !== 'new'}
	<div class="card empty">
		<p>Add your paychecks, child support, alimony or other income so the month view can show what's left over.</p>
		<button class="btn primary" onclick={() => open('new')}>+ Add income</button>
	</div>
{:else if data.income.length > 0}
	<ul class="card list items">
		{#each data.income as i (i.id)}
			<li>
				{#if editing === i.id}
					{@render incomeForm(i)}
				{:else}
					<button class="item" onclick={() => open(i)}>
						<span class="info">
							<span class="name">{i.name}</span>
							<span class="muted meta">
								{INCOME_FREQUENCIES[i.frequency as IncomeFrequency] ?? i.frequency}
								{#if i.kind === 'variable'}
									· varies{#if i.auto_estimate && i.estimate_cents !== i.amount_cents}, estimate from last 3{:else if data.averages[i.id]}, lately ~{money(data.averages[i.id].avg_cents)}{/if}
								{/if}
							</span>
							{#if i.notes}<span class="muted note">📝 {i.notes}</span>{/if}
						</span>
						<span class="num amount good">
							{#if i.kind === 'variable'}~{/if}{money(i.estimate_cents ?? i.amount_cents)}
						</span>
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

	.totals {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 1rem;
	}

	.totals > div {
		display: grid;
		gap: 0.15rem;
	}

	.totals span {
		font-size: 0.8rem;
		font-weight: 600;
	}

	.totals strong {
		font-size: 1.3rem;
	}

	.totals small,
	.small-text {
		font-size: 0.8rem;
	}

	.small-text {
		margin: 0;
		align-self: end;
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

	.note {
		font-size: 0.8rem;
		white-space: pre-wrap;
	}

	.editform {
		padding: 0.75rem 0;
	}

	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.preset {
		cursor: pointer;
		border: 1px solid var(--border);
		font: inherit;
		font-size: 0.85rem;
	}

	.preset.on {
		border-color: var(--accent);
		color: var(--accent);
	}

	.kind {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.kind-opt {
		display: grid;
		gap: 0.15rem;
		padding: 0.6rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 10px;
		cursor: pointer;
		font-size: 0.85rem;
	}

	.kind-opt input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.kind-opt.on {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 8%, transparent);
	}

	.kind-opt span {
		font-size: 0.78rem;
	}

	.hint-line {
		font-size: 0.78rem;
		color: var(--muted);
		font-weight: normal;
	}

	.linkish {
		all: unset;
		color: var(--accent);
		cursor: pointer;
		text-decoration: underline;
	}
</style>
