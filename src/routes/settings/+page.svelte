<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let busy = $state(false);
	const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString('en-US', { hour: 'numeric' });
	const working = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
</script>

<h1>Settings</h1>

{#if data.inAndroidApp}
	<section class="card stack">
		<h2>This phone</h2>
		<p>
			Load a <code>budget.db</code> from your computer, save a copy, or choose whether this app keeps its data on the
			phone or connects to your server.
		</p>
		<div class="row"><a class="btn primary" href="budget-app://options" data-sveltekit-reload>Phone app options</a></div>
	</section>
{:else if data.canBackup}
	<section class="card stack">
		<h2>Copy your data</h2>
		<p>
			Saves everything in one file, <code>budget.db</code>. Use it as a backup, or send it to your phone and load it in
			the Budget Android app.
		</p>
		<p class="muted small-text">
			Keep this file private: it has your whole budget, and your bank link if you set one up.
		</p>
		<div class="row"><a class="btn" href="/api/backup" download="budget.db">Save a copy</a></div>
	</section>
{/if}

<section class="card stack">
	<h2>Weekly reminder on your phone</h2>
	<p>
		Once a week Budget sends a notification listing the bills due in the next 7 days, anything still unpaid, and the
		income you're expecting. It shows on your phone and on a paired watch.
	</p>
	<ol class="steps">
		<li>Install the free <strong>ntfy</strong> app on your phone (App Store or Google Play).</li>
		<li>In ntfy, tap <strong>+</strong> (Subscribe to topic) and enter this topic name exactly:
			<code class="topic">{data.reminder.topic}</code>
		</li>
		<li>Turn the reminder on below and press <strong>Send a test now</strong>.</li>
	</ol>
	<p class="muted small-text">
		Budget has to be running on your computer to send it. If the computer was off at the time, it's sent the next time
		Budget starts that week. Apple Watch and Wear OS show it automatically if they mirror your phone's notifications.
	</p>

	<form method="POST" action="?/save" use:enhance={working} class="stack">
		{#if form?.error}<p class="error">{form.error}</p>{/if}
		{#if form?.message}<p class="notice">{form.message}</p>{/if}
		<label class="check"><input type="checkbox" name="enabled" checked={data.reminder.enabled} /> Send the weekly reminder</label>
		<div class="grid-2">
			<label>
				Day
				<select name="day" value={String(data.reminder.day)}>
					{#each DAYS as d, i}<option value={String(i)}>{d}</option>{/each}
				</select>
			</label>
			<label>
				Time
				<select name="hour" value={String(data.reminder.hour)}>
					{#each Array.from({ length: 24 }, (_, h) => h) as h}<option value={String(h)}>{hourLabel(h)}</option>{/each}
				</select>
			</label>
		</div>
		<details>
			<summary>Topic and server</summary>
			<div class="grid-2 adv">
				<label>Topic name <input name="topic" value={data.reminder.topic} autocomplete="off" spellcheck="false" /></label>
				<label>ntfy server <input name="server" value={data.reminder.server} autocomplete="off" spellcheck="false" /></label>
			</div>
			<p class="muted small-text">
				The message goes through the ntfy server, and anyone who knows the topic name can read it, so keep the long random
				name. If you run your own ntfy server, put its address here.
			</p>
		</details>
		<div class="row">
			<button class="btn primary" disabled={busy}>Save</button>
			<button class="btn" formaction="?/test" disabled={busy}>{busy ? 'Sending…' : 'Send a test now'}</button>
		</div>
		{#if data.reminder.lastError}<p class="error small-text">Last attempt failed: {data.reminder.lastError}</p>{/if}
		{#if data.reminder.lastSent}<p class="muted small-text">Last weekly reminder: week of {data.reminder.lastSent}.</p>{/if}
	</form>

	<div>
		<span class="section-title">What it would say right now</span>
		<pre class="preview">{data.preview}</pre>
	</div>
</section>

<style>
	section + section {
		margin-top: 1rem;
	}

	h1 {
		margin-top: 0;
	}

	.steps {
		margin: 0;
		padding-left: 1.25rem;
		display: grid;
		gap: 0.35rem;
	}

	.topic {
		display: inline-block;
		margin-top: 0.2rem;
		padding: 0.15rem 0.45rem;
		border-radius: 6px;
		background: var(--surface-2);
		font-size: 0.9rem;
		user-select: all;
	}

	.small-text {
		font-size: 0.8rem;
		margin: 0;
	}

	.notice {
		padding: 0.6rem 0.8rem;
		border-radius: 10px;
		background: color-mix(in srgb, var(--good) 12%, transparent);
		color: var(--good);
		font-weight: 600;
		margin: 0;
	}

	details summary {
		cursor: pointer;
		font-weight: 600;
		font-size: 0.9rem;
	}

	.adv {
		margin: 0.5rem 0;
	}

	.section-title {
		font-weight: 700;
		font-size: 0.9rem;
	}

	.preview {
		white-space: pre-wrap;
		font-family: inherit;
		font-size: 0.85rem;
		background: var(--surface-2);
		padding: 0.75rem;
		border-radius: 10px;
		margin: 0.4rem 0 0;
	}
</style>
