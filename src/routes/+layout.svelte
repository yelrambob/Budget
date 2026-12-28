<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import PhoneLink from '$lib/PhoneLink.svelte';

	let { children, data } = $props();
	let stopped = $state(false);
	let showPhone = $state(false);

	async function quit() {
		if (!confirm('Quit Budget? Everything is already saved. Double-click Budget to start it again.')) return;
		try {
			const res = await fetch('/api/quit', { method: 'POST', headers: { 'content-type': 'application/json' } });
			if (!res.ok) throw new Error();
			stopped = true;
		} catch {
			alert("Couldn't quit Budget. You can end it in Task Manager instead.");
		}
	}

	const links = [
		{ href: '/', label: 'Month', icon: '📅' },
		{ href: '/bills', label: 'Bills', icon: '🧾' },
		{ href: '/income', label: 'Income', icon: '💵' },
		{ href: '/debts', label: 'Debts', icon: '💳' },
		{ href: '/accounts', label: 'Accounts', icon: '🏦' },
		{ href: '/activity', label: 'Activity', icon: '🧮' }
	];

	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

<header>
	<div class="inner">
		<a class="brand" href="/">💸 Budget</a>
		<nav class="top">
			{#each links as l}
				<a href={l.href} class:active={isActive(l.href)}>{l.label}</a>
			{/each}
		</nav>
		{#if !stopped}
			<div class="tools">
				<a class="tool" href="/settings" title="Settings and reminders" aria-label="Settings">⚙️</a>
				{#if data.canQuit && data.phone}
					<button class="tool" onclick={() => (showPhone = true)} title="Open Budget on your phone">📱 Phone</button>
				{/if}
				{#if data.canQuit}
					<button class="tool quit" onclick={quit} title="Stop Budget">⏻ Quit</button>
				{/if}
			</div>
		{/if}
	</div>
</header>

{#if showPhone && data.phone}
	<PhoneLink addresses={data.phone} onclose={() => (showPhone = false)} />
{/if}

<main>
	{#if stopped}
		<div class="stopped">
			<h1>Budget has stopped</h1>
			<p>Everything is saved. You can close this tab.</p>
			<p class="muted">To use it again, double-click Budget.</p>
		</div>
	{:else}
		{@render children()}
	{/if}
</main>

<nav class="bottom">
	{#each links as l}
		<a href={l.href} class:active={isActive(l.href)}>
			<span class="icon">{l.icon}</span>
			<span>{l.label}</span>
		</a>
	{/each}
</nav>

<style>
	header {
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		z-index: 10;
		padding-top: env(safe-area-inset-top);
	}

	.inner {
		max-width: 860px;
		margin: 0 auto;
		padding: 0.75rem 1rem;
		display: flex;
		align-items: center;
		gap: 1.5rem;
	}

	.brand {
		font-weight: 800;
		font-size: 1.1rem;
		color: var(--text);
		text-decoration: none;
	}

	.tools {
		margin-left: auto;
		display: flex;
		gap: 0.4rem;
	}

	.tool {
		text-decoration: none;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
		background: none;
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.3rem 0.7rem;
		cursor: pointer;
	}

	.tool:hover {
		color: var(--accent);
		border-color: var(--accent);
	}

	.quit:hover {
		color: var(--bad);
		border-color: var(--bad);
	}

	.stopped {
		text-align: center;
		padding: 4rem 1rem;
	}

	nav.top {
		display: flex;
		gap: 0.25rem;
	}

	nav a {
		color: var(--muted);
		text-decoration: none;
		font-weight: 600;
	}

	nav.top a {
		padding: 0.4rem 0.75rem;
		border-radius: 8px;
	}

	nav.top a.active {
		color: var(--text);
		background: var(--surface-2);
	}

	main {
		max-width: 860px;
		margin: 0 auto;
		padding: 1.25rem 1rem 6rem;
	}

	nav.bottom {
		display: none;
	}

	@media (max-width: 640px) {
		.tools {
		margin-left: auto;
		display: flex;
		gap: 0.4rem;
	}

	.tool {
		text-decoration: none;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
		background: none;
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.3rem 0.7rem;
		cursor: pointer;
	}

	.tool:hover {
		color: var(--accent);
		border-color: var(--accent);
	}

	.quit:hover {
		color: var(--bad);
		border-color: var(--bad);
	}

	.stopped {
		text-align: center;
		padding: 4rem 1rem;
	}

	nav.top {
			display: none;
		}

		nav.bottom {
			display: grid;
			grid-template-columns: repeat(6, 1fr);
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			background: var(--surface);
			border-top: 1px solid var(--border);
			padding-bottom: env(safe-area-inset-bottom);
			z-index: 10;
		}

		nav.bottom a {
			display: grid;
			justify-items: center;
			gap: 0.1rem;
			padding: 0.5rem 0 0.6rem;
			font-size: 0.72rem;
		}

		nav.bottom .icon {
			font-size: 1.25rem;
		}

		nav.bottom a.active {
			color: var(--accent);
		}
	}
</style>
