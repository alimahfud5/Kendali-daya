import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BackendUnavailableError,
  isJsonContentType,
  isValidBootstrapPayload,
  parseJsonResponse,
} from './responseGuard.ts';
import { localStoreApi } from './localStore.ts';

describe('responseGuard', () => {
  it('recognizes JSON content types strictly', () => {
    assert.equal(isJsonContentType('application/json'), true);
    assert.equal(isJsonContentType('application/json; charset=utf-8'), true);
    assert.equal(isJsonContentType('application/problem+json'), true);
    assert.equal(isJsonContentType('text/html; charset=utf-8'), false);
    assert.equal(isJsonContentType('text/plain'), false);
    assert.equal(isJsonContentType(null), false);
    assert.equal(isJsonContentType(''), false);
  });

  it('rejects 200 text/html SPA fallback with BackendUnavailableError', async () => {
    const htmlFallback = new Response('<!doctype html><html><body></body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

    await assert.rejects(
      () => parseJsonResponse(htmlFallback),
      (err: unknown) => {
        assert.ok(err instanceof BackendUnavailableError);
        assert.equal(err.reason, 'non_json');
        return true;
      }
    );
  });

  it('rejects corrupted JSON response with invalid_payload reason', async () => {
    const broken = new Response('{not valid json', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

    await assert.rejects(
      () => parseJsonResponse(broken),
      (err: unknown) => {
        assert.ok(err instanceof BackendUnavailableError);
        assert.equal(err.reason, 'invalid_payload');
        return true;
      }
    );
  });

  it('preserves API validation errors instead of treating backend as unavailable', async () => {
    const validationErr = new Response(
      JSON.stringify({ error: 'Input tidak valid', fields: { macAddress: 'Format salah' } }),
      {
        status: 400,
        headers: { 'content-type': 'application/json' },
      }
    );

    await assert.rejects(
      () => parseJsonResponse(validationErr),
      (err: unknown) => {
        assert.equal(err instanceof BackendUnavailableError, false);
        assert.ok(err instanceof Error);
        const typed = err as Error & { status?: number; fields?: Record<string, string> };
        assert.equal(typed.status, 400);
        assert.equal(typed.fields?.macAddress, 'Format salah');
        return true;
      }
    );
  });

  it('validates bootstrap payload shape', () => {
    assert.equal(isValidBootstrapPayload({}), false);
    assert.equal(isValidBootstrapPayload(null), false);
    assert.equal(
      isValidBootstrapPayload({
        devices: [],
        schedules: [],
        logs: [],
        settings: {},
        summary: {},
      }),
      true
    );
    assert.equal(
      isValidBootstrapPayload({
        devices: 'not-an-array',
        schedules: [],
        logs: [],
        settings: {},
        summary: {},
      }),
      false
    );
  });
});

describe('localStoreApi', () => {
  it('bootstraps initial seed data and supports device lifecycle', async () => {
    const boot = await localStoreApi.bootstrap();
    assert.equal(boot.devices.length, 6);
    assert.equal(boot.schedules.length, 3);
    assert.equal(boot.logs.length, 3);

    const created = await localStoreApi.createDevice({
      name: 'PC Uji Lokal',
      macAddress: 'AA-BB-CC-DD-EE-01',
      ipAddress: '192.168.1.222',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Windows',
      group: 'Kantor',
      location: 'Ruang Uji',
    });
    assert.equal(created.device.macAddress, 'AA:BB:CC:DD:EE:01');
    assert.equal(created.device.powerState, 'offline');

    const woken = await localStoreApi.sendPowerAction(created.device.id, 'wake', 0);
    assert.equal(woken.device.powerState, 'booting');
    assert.ok(woken.magicPacketHex && woken.magicPacketHex.split(' ').length === 102);

    const deleted = await localStoreApi.deleteDevice(created.device.id);
    assert.equal(deleted.ok, true);
  });
});
