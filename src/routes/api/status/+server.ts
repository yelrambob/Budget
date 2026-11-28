import { json } from '@sveltejs/kit';

// Lets the desktop launcher tell whether Budget is already running on its port.
export const GET = () => json({ app: 'budget' });
