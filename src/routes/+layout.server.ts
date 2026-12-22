import type { LayoutServerLoad } from './$types';
import { canQuit } from '$lib/server/quit';
import { phoneAddresses } from '$lib/server/network';

export const load: LayoutServerLoad = (event) => {
	// Both are only for the computer running Budget (the desktop app), not for a phone or a server install.
	const local = canQuit(event);
	return { canQuit: local, phone: local ? phoneAddresses(event.url.port) : null };
};
