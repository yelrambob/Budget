import { json, text, type Handle } from '@sveltejs/kit';

/**
 * Blocks form submissions coming from other websites (CSRF).
 *
 * SvelteKit's built-in check compares against one fixed origin, which breaks a
 * self-hosted app reached as http://localhost, a Wi-Fi IP and a Tailscale name.
 * So we turn that off (svelte.config.js) and instead require the browser's Origin
 * header to name the same host the request was sent to, over any protocol.
 */
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

export const handle: Handle = async ({ event, resolve }) => {
	const { request } = event;
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
		const origin = request.headers.get('origin');
		const host = request.headers.get('host');
		let sameHost = false;
		try {
			sameHost = !!origin && !!host && new URL(origin).host === host;
		} catch {}

		if (FORM_TYPES.includes(type) && !sameHost) {
			const message = `Blocked a form submission from another site (${origin ?? 'unknown origin'}).`;
			return request.headers.get('accept') === 'application/json'
				? json({ message }, { status: 403 })
				: text(message, { status: 403 });
		}
	}
	return resolve(event);
};

import type { ServerInit } from '@sveltejs/kit';
import { startAutoSync } from '$lib/server/bank';

/** Once the server starts: keep linked bank data fresh in the background. */
export const init: ServerInit = () => {
	startAutoSync();
};
