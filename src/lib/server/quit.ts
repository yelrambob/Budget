import type { RequestEvent } from '@sveltejs/kit';

/**
 * Quitting is offered only by the desktop app and the start scripts (they set BUDGET_QUIT=1),
 * not on a home server, and only to a browser on the same computer: a phone on the Wi-Fi
 * can't shut it down for everyone.
 */
export function canQuit(event: Pick<RequestEvent, 'getClientAddress'>) {
	if (process.env.BUDGET_QUIT !== '1') return false;
	let addr = '';
	try {
		addr = event.getClientAddress();
	} catch {
		return false;
	}
	return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}
