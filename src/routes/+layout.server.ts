import type { LayoutServerLoad } from './$types';
import { canQuit } from '$lib/server/quit';

export const load: LayoutServerLoad = (event) => ({ canQuit: canQuit(event) });
