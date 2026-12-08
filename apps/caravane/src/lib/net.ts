import 'server-only'
import os from 'node:os'

// The laptop's addresses on the local network, best first (the router's usual ranges).
export function lanAddresses(): { name: string; address: string }[] {
  const out: { name: string; address: string; rank: number }[] = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue
      if (a.address.startsWith('169.254.')) continue // no router answered (self-assigned)
      const rank = a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 2 : 3
      // Virtual adapters (Hyper-V, WSL, VirtualBox, VPN) are rarely the Wi-Fi the phones use.
      const virtual = /vethernet|virtual|vbox|vmware|wsl|hyper-v|tailscale|zerotier|vpn/i.test(name) ? 10 : 0
      out.push({ name, address: a.address, rank: rank + virtual })
    }
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ name, address }) => ({ name, address }))
}

export const appPort = () => Number(process.env.PORT || 8080)
