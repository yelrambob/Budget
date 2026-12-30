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

/**
 * Who may download the whole database. It includes the bank link, so other devices on the Wi-Fi
 * can't. On the Android app, every request already comes from the app itself. Checking the host
 * name stops a website from reaching this through a domain it points at this computer.
 */
export function canBackup(event: Pick<RequestEvent, 'getClientAddress' | 'url'>) {
	if (process.env.BUDGET_ANDROID === '1') return true;
	return canQuit(event) && ['localhost', '127.0.0.1', '[::1]'].includes(event.url.hostname);
}
