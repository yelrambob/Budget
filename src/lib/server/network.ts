import { networkInterfaces } from 'node:os';

export interface PhoneAddress {
	url: string;
	/** What kind of network it is, for the "if that doesn't work" list. */
	label: string;
}

const isPrivate = (ip: string) =>
	ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
const isTailscale = (ip: string) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);
// Adapters a phone can't reach: virtual machines, WSL, Docker and the like.
const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|docker|wsl|bridge|^br-|^veth|loopback|npcap/i;

/** Addresses of this computer that a phone could open Budget on, best first. */
export function phoneAddresses(port: string): PhoneAddress[] {
	const out: (PhoneAddress & { rank: number })[] = [];
	for (const [name, addrs] of Object.entries(networkInterfaces())) {
		for (const a of addrs ?? []) {
			if (a.family !== 'IPv4' || a.internal) continue;
			const url = `http://${a.address}${port ? `:${port}` : ''}`;
			if (isTailscale(a.address) || /tailscale/i.test(name)) {
				out.push({ url, label: 'Tailscale (works away from home)', rank: 3 });
			} else if (isPrivate(a.address) && !VIRTUAL.test(name)) {
				const rank = a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2;
				out.push({ url, label: /wi-?fi|wlan|wireless|^wl/i.test(name) ? 'Wi-Fi' : 'Home network', rank });
			}
		}
	}
	return out.sort((a, b) => a.rank - b.rank).map(({ url, label }) => ({ url, label }));
}
