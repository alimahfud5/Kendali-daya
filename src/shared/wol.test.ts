import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMagicPacketBytes,
  formatMagicPacketHex,
  formatUptime,
  isValidIpv4,
  isValidMacAddress,
  isValidWolPort,
  normalizeMacAddress,
  suggestBroadcastAddress,
} from './wol';
import {
  canPerformAction,
  computeDashboardSummary,
  isValidScheduleTime,
  validateDeviceInput,
} from './validation';
import type { ComputerDevice } from './types';

test('normalizeMacAddress handles colons, dashes, dots, and lowercase', () => {
  assert.equal(normalizeMacAddress('a4-bb-6d-12-34-56'), 'A4:BB:6D:12:34:56');
  assert.equal(normalizeMacAddress('a4bb.6d12.3456'), 'A4:BB:6D:12:34:56');
  assert.equal(normalizeMacAddress('  00:1a:2b:3c:4d:5e  '), '00:1A:2B:3C:4D:5E');
  assert.equal(normalizeMacAddress('ZZ:11:22:33:44:55'), null);
  assert.equal(normalizeMacAddress('12:34:56'), null);
  assert.equal(isValidMacAddress('A4:BB:6D:12:34:56'), true);
});

test('buildMagicPacketBytes creates standard 102-byte IEEE Wake-on-LAN packet', () => {
  const bytes = buildMagicPacketBytes('A4:BB:6D:12:34:56');
  assert.equal(bytes.length, 102);
  // First 6 bytes must be 0xFF
  for (let i = 0; i < 6; i++) {
    assert.equal(bytes[i], 0xff);
  }
  // Remaining 16 repetitions must match the MAC bytes
  const expectedMac = [0xa4, 0xbb, 0x6d, 0x12, 0x34, 0x56];
  for (let rep = 0; rep < 16; rep++) {
    for (let j = 0; j < 6; j++) {
      assert.equal(bytes[6 + rep * 6 + j], expectedMac[j]);
    }
  }
  const preview = formatMagicPacketHex(bytes, true);
  assert.ok(preview.startsWith('FF FF FF FF FF FF A4 BB 6D 12 34 56'));
});

test('IPv4, port, and broadcast suggestion helpers validate properly', () => {
  assert.equal(isValidIpv4('192.168.1.45'), true);
  assert.equal(isValidIpv4('999.168.1.1'), false);
  assert.equal(isValidIpv4('not-an-ip'), false);
  assert.equal(isValidWolPort(9), true);
  assert.equal(isValidWolPort(7), true);
  assert.equal(isValidWolPort(0), false);
  assert.equal(isValidWolPort(70000), false);
  assert.equal(suggestBroadcastAddress('192.168.10.22'), '192.168.10.255');
  assert.equal(suggestBroadcastAddress('invalid'), '255.255.255.255');
});

test('validateDeviceInput rejects invalid fields and normalizes valid entries', () => {
  const invalid = validateDeviceInput({
    name: 'A',
    macAddress: 'invalid-mac',
    ipAddress: '300.1.1.1',
    broadcastAddress: 'bad',
    wolPort: 0,
    location: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.macAddress);
  assert.ok(invalid.errors.ipAddress);
  assert.ok(invalid.errors.broadcastAddress);
  assert.ok(invalid.errors.wolPort);
  assert.ok(invalid.errors.location);

  const valid = validateDeviceInput({
    name: 'PC Kasir Utama',
    macAddress: 'd8-cb-8a-4f-10-22',
    ipAddress: '192.168.1.50',
    broadcastAddress: '192.168.1.255',
    wolPort: 9,
    os: 'Windows',
    group: 'Operasional',
    location: 'Lantai 1',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized?.macAddress, 'D8:CB:8A:4F:10:22');
});

test('canPerformAction enforces valid power transitions', () => {
  assert.equal(canPerformAction('offline', 'wake'), true);
  assert.equal(canPerformAction('sleep', 'wake'), true);
  assert.equal(canPerformAction('online', 'wake'), false);
  assert.equal(canPerformAction('online', 'shutdown'), true);
  assert.equal(canPerformAction('offline', 'shutdown'), false);
  assert.equal(canPerformAction('shutting_down', 'cancel'), true);
  assert.equal(canPerformAction('online', 'cancel'), false);
  assert.equal(canPerformAction('shutting_down', 'force_shutdown'), true);
});

test('computeDashboardSummary aggregates states accurately', () => {
  const sample = (id: string, powerState: ComputerDevice['powerState'], agentPaired = false): ComputerDevice => ({
    id,
    name: id,
    hostname: id,
    macAddress: 'AA:BB:CC:DD:EE:01',
    ipAddress: '192.168.1.10',
    broadcastAddress: '192.168.1.255',
    wolPort: 9,
    os: 'Windows',
    group: 'Kantor',
    location: 'Lt 1',
    description: '',
    powerState,
    connectionMode: agentPaired ? 'agent' : 'demo',
    agentPaired,
    agentTokenPreview: agentPaired ? 'kd_ab...89' : null,
    lastHeartbeatAt: null,
    lastPowerChangeAt: new Date().toISOString(),
    uptimeSeconds: 0,
    pendingAction: null,
    pendingTargetAt: null,
    wolPacketCount: 0,
    createdAt: new Date().toISOString(),
  });

  const summary = computeDashboardSummary(
    [sample('a', 'online', true), sample('b', 'online'), sample('c', 'offline'), sample('d', 'sleep'), sample('e', 'booting')],
    2
  );
  assert.deepEqual(summary, {
    total: 5,
    online: 2,
    offline: 1,
    sleep: 1,
    transitioning: 1,
    agentsPaired: 1,
    activeSchedules: 2,
  });
});

test('formatUptime and isValidScheduleTime behave cleanly', () => {
  assert.equal(formatUptime(0), '—');
  assert.equal(formatUptime(1800), '30m');
  assert.equal(formatUptime(7500), '2j 5m');
  assert.equal(formatUptime(90060), '1 hari 1j');
  assert.equal(isValidScheduleTime('07:30'), true);
  assert.equal(isValidScheduleTime('23:59'), true);
  assert.equal(isValidScheduleTime('25:00'), false);
});

test('formatMagicPacketRows covers exact 102 bytes without mismatch', async () => {
  const { formatMagicPacketRows } = await import('./wol');
  const rows = formatMagicPacketRows('A4:BB:6D:18:4C:01');
  assert.equal(rows.length, 9);
  assert.equal(rows[0].offset, '0x00–0x05');
  assert.equal(rows[8].offset, '0x5A–0x65');
  const totalBytes = rows.reduce((sum, r) => sum + r.hex.trim().split(/\s+/).length, 0);
  assert.equal(totalBytes, 102);
});
