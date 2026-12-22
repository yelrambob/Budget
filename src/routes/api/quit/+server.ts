import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { canQuit } from '$lib/server/quit';
import { db } from '$lib/server/db';

/** Stop Budget. The page calls this from the Quit button. */
export const POST: RequestHandler = (event) => {
	if (!canQuit(event)) error(403, 'Quit is only available on the computer running Budget.');
	// Let the response reach the browser, then save everything to disk and exit.
	setTimeout(() => {
		try {
			db.close();
		} catch {}
		process.exit(0);
	}, 300);
	return json({ ok: true });
};
