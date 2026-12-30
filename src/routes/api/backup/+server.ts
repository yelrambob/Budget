import { error } from '@sveltejs/kit';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { RequestHandler } from './$types';
import { canBackup } from '$lib/server/quit';
import { dataDir, db } from '$lib/server/db';

/**
 * A complete copy of the database, safe to take while Budget is running. (Copying budget.db by
 * hand can miss the latest changes, which may still be in budget.db-wal.)
 */
export const GET: RequestHandler = (event) => {
	if (!canBackup(event)) error(403, 'A copy can only be saved on the computer running Budget.');
	// In the data folder because Android apps have no shared temporary folder.
	const dir = mkdtempSync(join(dataDir, 'backup-'));
	try {
		const file = join(dir, 'budget.db');
		db.prepare('VACUUM INTO ?').run(file);
		return new Response(new Uint8Array(readFileSync(file)), {
			headers: {
				'content-type': 'application/octet-stream',
				'content-disposition': 'attachment; filename="budget.db"',
				'cache-control': 'no-store'
			}
		});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};
