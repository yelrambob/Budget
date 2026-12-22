<script lang="ts">
	import QRCode from 'qrcode';

	interface Props {
		addresses: { url: string; label: string }[];
		onclose: () => void;
	}
	let { addresses, onclose }: Props = $props();

	let selected = $state(0);
	const current = $derived(addresses[selected]);
	let svg = $state('');
	$effect(() => {
		if (!current) return;
		QRCode.toString(current.url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((s) => (svg = s));
	});

	let dialog: HTMLDialogElement;
	$effect(() => dialog.showModal());
</script>

<dialog bind:this={dialog} onclose={onclose} onclick={(e) => e.target === dialog && dialog.close()}>
	<div class="body stack">
		<div class="row">
			<h2>Open on your phone</h2>
			<span class="spacer"></span>
			<button class="btn small" onclick={() => dialog.close()} aria-label="Close">✕</button>
		</div>

		{#if !current}
			<p>
				This computer doesn't seem to be on a home network right now. Connect it to your Wi-Fi (or plug in its network
				cable) and try again.
			</p>
		{:else}
			<ol class="steps">
				<li>Connect your phone to the <strong>same Wi-Fi</strong> as this computer.</li>
				<li>Point the phone's camera at this code and tap the link. Or type the address into its browser.</li>
				<li>
					In the browser's menu, choose <strong>Add to Home Screen</strong> so it opens like an app.
				</li>
			</ol>

			<div class="qr" aria-label="QR code for {current.url}">{@html svg}</div>
			<p class="url num">{current.url}</p>

			{#if addresses.length > 1}
				<div class="others">
					<span class="muted small">If that doesn't open, try:</span>
					{#each addresses as a, i}
						{#if i !== selected}
							<button class="pill other" onclick={() => (selected = i)}>{a.url} · {a.label}</button>
						{/if}
					{/each}
				</div>
			{/if}

			<details class="help">
				<summary>It won't open on my phone</summary>
				<ul>
					<li>Budget has to be running on this computer, and the phone has to be on the same Wi-Fi (not cellular data).</li>
					<li>
						<strong>Windows:</strong> the first time Budget started, Windows asked whether to allow it on networks. If
						that was declined, open <em>Windows Security → Firewall &amp; network protection → Allow an app through
						firewall</em>, and tick <strong>Private</strong> for Budget. Also make sure your Wi-Fi is set to a
						<em>Private</em> network, not Public.
					</li>
					<li>Some guest or work Wi-Fi networks block devices from reaching each other.</li>
					<li>
						The address can change when your router restarts. If the home-screen icon stops working, open this again
						and re-add it.
					</li>
					<li>Away from home: install Tailscale on this computer and your phone (see the README).</li>
				</ul>
			</details>
		{/if}
	</div>
</dialog>

<style>
	dialog {
		border: none;
		border-radius: 16px;
		padding: 0;
		width: min(420px, calc(100vw - 2rem));
		max-height: calc(100vh - 2rem);
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.35);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.45);
	}

	.body {
		padding: 1.25rem;
	}

	h2 {
		margin: 0;
	}

	.steps {
		margin: 0;
		padding-left: 1.25rem;
		display: grid;
		gap: 0.3rem;
		font-size: 0.9rem;
	}

	.qr {
		width: 220px;
		margin: 0.5rem auto 0;
		background: white;
		padding: 8px;
		border-radius: 12px;
	}

	.qr :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}

	.url {
		text-align: center;
		font-weight: 700;
		font-size: 1.1rem;
		margin: 0;
		user-select: all;
	}

	.others {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
		justify-content: center;
	}

	.small {
		font-size: 0.8rem;
	}

	.other {
		cursor: pointer;
		border: 1px solid var(--border);
		font: inherit;
		font-size: 0.75rem;
	}

	.help {
		font-size: 0.85rem;
	}

	.help summary {
		cursor: pointer;
		font-weight: 600;
	}

	.help ul {
		padding-left: 1.1rem;
		display: grid;
		gap: 0.35rem;
	}
</style>
