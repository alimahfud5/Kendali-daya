/**
 * Pure Wake-on-LAN (WoL) utilities.
 * Builds standard 102-byte Magic Packets (6x 0xFF followed by 16x MAC address bytes)
 * and normalizes/validates MAC, IPv4, and port inputs.
 */

const MAC_HEX_REGEX = /^[0-9A-Fa-f]{12}$/;
const IPV4_REGEX = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function normalizeMacAddress(input: string): string | null {
  const cleaned = input.trim().replace(/[:\-\.\s]/g, '');
  if (!MAC_HEX_REGEX.test(cleaned)) {
    return null;
  }
  const upper = cleaned.toUpperCase();
  const octets: string[] = [];
  for (let i = 0; i < 12; i += 2) {
    octets.push(upper.slice(i, i + 2));
  }
  return octets.join(':');
}

export function isValidMacAddress(input: string): boolean {
  return normalizeMacAddress(input) !== null;
}

export function isValidIpv4(input: string): boolean {
  return IPV4_REGEX.test(input.trim());
}

export function isValidWolPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function macToBytes(mac: string): Uint8Array {
  const normalized = normalizeMacAddress(mac);
  if (!normalized) {
    throw new Error(`Alamat MAC tidak valid: ${mac}`);
  }
  const hexPairs = normalized.split(':');
  return Uint8Array.from(hexPairs.map((pair) => parseInt(pair, 16)));
}

/**
 * Generates a standard IEEE Wake-on-LAN magic packet (102 bytes).
 * Bytes 0..5:   0xFF synchronization stream
 * Bytes 6..101: Target MAC repeated 16 times
 */
export function buildMagicPacketBytes(mac: string): Uint8Array {
  const macBytes = macToBytes(mac);
  const packet = new Uint8Array(6 + 16 * 6);
  for (let i = 0; i < 6; i++) {
    packet[i] = 0xff;
  }
  for (let rep = 0; rep < 16; rep++) {
    packet.set(macBytes, 6 + rep * 6);
  }
  return packet;
}

export function formatMagicPacketHex(bytes: Uint8Array, previewOnly = false): string {
  const slice = previewOnly ? bytes.subarray(0, 24) : bytes;
  return Array.from(slice)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

export function formatMagicPacketRows(mac: string): Array<{ label: string; offset: string; hex: string }> {
  const normalized = normalizeMacAddress(mac);
  if (!normalized) return [];
  const octets = normalized.replace(/:/g, ' ');
  const rows: Array<{ label: string; offset: string; hex: string }> = [
    { label: 'Sinkronisasi', offset: '0x00–0x05', hex: 'FF FF FF FF FF FF' },
  ];
  for (let i = 0; i < 8; i++) {
    const startByte = 6 + i * 12;
    const endByte = startByte + 11;
    rows.push({
      label: `MAC ×${i * 2 + 1}–${i * 2 + 2}`,
      offset: `0x${startByte.toString(16).toUpperCase().padStart(2, '0')}–0x${endByte.toString(16).toUpperCase().padStart(2, '0')}`,
      hex: `${octets}  ${octets}`,
    });
  }
  return rows;
}

export function suggestBroadcastAddress(ip: string): string {
  if (!isValidIpv4(ip)) {
    return '255.255.255.255';
  }
  const parts = ip.trim().split('.');
  return `${parts[0]}.${parts[1]}.${parts[2]}.255`;
}

export function formatUptime(totalSeconds: number): string {
  if (totalSeconds <= 0) return '—';
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) {
    if (hours > 0) return `${days} hari ${hours}j`;
    if (minutes > 0) return `${days} hari ${minutes}m`;
    return `${days} hari`;
  }
  if (hours > 0) return `${hours}j ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}
