import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
export default {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter(),
		// Replaced by a host-based check in src/hooks.server.ts that works over http://localhost,
		// a LAN IP and a Tailscale name alike.
		csrf: { trustedOrigins: ['*'] }
	}
};
