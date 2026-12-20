import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import type { PowerAction, PowerSchedule, ScheduleDay } from './src/shared/types.ts';
import {
  computeDashboardSummary,
  isValidScheduleTime,
  validateDeviceInput,
} from './src/shared/validation.ts';
import { buildMagicPacketBytes, formatMagicPacketHex } from './src/shared/wol.ts';
import {
  createAgentToken,
  store,
  toPublicDevice,
  verifyAgentToken,
} from './server/store.ts';
import { executePowerAction, findDeviceByAgentToken } from './server/powerEngine.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const VALID_ACTIONS: PowerAction[] = ['wake', 'shutdown', 'force_shutdown', 'reboot', 'sleep', 'cancel'];
const VALID_SCHEDULE_DAYS: ScheduleDay[] = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Lightweight security headers (compatible with iframe preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- Bootstrap / Dashboard State ---
  app.get('/api/bootstrap', (_req, res) => {
    const data = store.get();
    const devices = data.devices.map(toPublicDevice);
    const activeSchedules = data.schedules.filter((s) => s.enabled).length;
    res.json({
      devices,
      schedules: data.schedules,
      logs: data.logs.slice(0, 120),
      settings: {
        ...data.settings,
        lanWolEnabled: process.env.ALLOW_LAN_WOL === 'true',
      },
      summary: computeDashboardSummary(devices, activeSchedules),
    });
  });

  // --- Devices CRUD ---
  app.get('/api/devices', (_req, res) => {
    res.json({ devices: store.get().devices.map(toPublicDevice) });
  });

  app.post('/api/devices', (req, res) => {
    const validation = validateDeviceInput(req.body ?? {});
    if (!validation.valid || !validation.normalized) {
      return res.status(400).json({ error: 'Data perangkat belum valid.', fields: validation.errors });
    }
    const input = validation.normalized;
    const data = store.get();
    const duplicateMac = data.devices.find((d) => d.macAddress === input.macAddress);
    if (duplicateMac) {
      return res.status(409).json({
        error: `Alamat MAC ${input.macAddress} sudah terdaftar pada "${duplicateMac.name}".`,
        fields: { macAddress: `MAC sudah dipakai oleh ${duplicateMac.name}` },
      });
    }

    const nowIso = new Date().toISOString();
    const id = `pc-${crypto.randomBytes(5).toString('hex')}`;
    const device = {
      id,
      name: input.name,
      hostname: input.hostname || id.toUpperCase(),
      macAddress: input.macAddress,
      ipAddress: input.ipAddress,
      broadcastAddress: input.broadcastAddress,
      wolPort: input.wolPort,
      os: input.os,
      group: input.group,
      location: input.location,
      description: input.description || '',
      powerState: 'offline' as const,
      connectionMode: input.connectionMode || 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      agentTokenHash: null,
      lastHeartbeatAt: null,
      lastPowerChangeAt: nowIso,
      uptimeSeconds: 0,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 0,
      createdAt: nowIso,
    };

    data.devices.unshift(device);
    store.save();
    store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: 'create_device',
      mode: 'system',
      status: 'berhasil',
      message: `Perangkat baru ditambahkan (${device.macAddress} · ${device.ipAddress}).`,
      targetAddress: device.ipAddress,
    });

    return res.status(201).json({ device: toPublicDevice(device) });
  });

  app.patch('/api/devices/:id', (req, res) => {
    const data = store.get();
    const existing = data.devices.find((d) => d.id === req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    }

    const merged = {
      name: req.body?.name ?? existing.name,
      hostname: req.body?.hostname ?? existing.hostname,
      macAddress: req.body?.macAddress ?? existing.macAddress,
      ipAddress: req.body?.ipAddress ?? existing.ipAddress,
      broadcastAddress: req.body?.broadcastAddress ?? existing.broadcastAddress,
      wolPort: req.body?.wolPort ?? existing.wolPort,
      os: req.body?.os ?? existing.os,
      group: req.body?.group ?? existing.group,
      location: req.body?.location ?? existing.location,
      description: req.body?.description ?? existing.description,
      connectionMode: req.body?.connectionMode ?? existing.connectionMode,
    };

    const validation = validateDeviceInput(merged);
    if (!validation.valid || !validation.normalized) {
      return res.status(400).json({ error: 'Perubahan belum valid.', fields: validation.errors });
    }

    const input = validation.normalized;
    const duplicate = data.devices.find((d) => d.id !== existing.id && d.macAddress === input.macAddress);
    if (duplicate) {
      return res.status(409).json({
        error: `Alamat MAC ${input.macAddress} sudah digunakan perangkat "${duplicate.name}".`,
        fields: { macAddress: `MAC sudah dipakai oleh ${duplicate.name}` },
      });
    }

    existing.name = input.name;
    existing.hostname = input.hostname || existing.hostname;
    existing.macAddress = input.macAddress;
    existing.ipAddress = input.ipAddress;
    existing.broadcastAddress = input.broadcastAddress;
    existing.wolPort = input.wolPort;
    existing.os = input.os;
    existing.group = input.group;
    existing.location = input.location;
    existing.description = input.description || '';
    existing.connectionMode = input.connectionMode || existing.connectionMode;

    store.save();
    store.addLog({
      deviceId: existing.id,
      deviceName: existing.name,
      action: 'update_device',
      mode: 'system',
      status: 'berhasil',
      message: `Konfigurasi perangkat diperbarui (${existing.ipAddress}).`,
      targetAddress: existing.ipAddress,
    });

    return res.json({ device: toPublicDevice(existing) });
  });

  app.delete('/api/devices/:id', (req, res) => {
    const data = store.get();
    const idx = data.devices.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    }
    const [removed] = data.devices.splice(idx, 1);
    data.commands = data.commands.filter((c) => c.deviceId !== removed.id);
    store.save();
    store.addLog({
      deviceId: null,
      deviceName: removed.name,
      action: 'delete_device',
      mode: 'system',
      status: 'berhasil',
      message: `Perangkat "${removed.name}" (${removed.macAddress}) dihapus dari daftar.`,
    });
    return res.json({ ok: true, id: removed.id });
  });

  // --- Power Control ---
  app.post('/api/devices/:id/power', async (req, res) => {
    const action = req.body?.action as PowerAction;
    if (!VALID_ACTIONS.includes(action)) {
      return res.status(400).json({ error: 'Aksi daya tidak valid.' });
    }
    const delaySeconds = Number(req.body?.delaySeconds ?? 0);
    const result = await executePowerAction(req.params.id, action, delaySeconds);
    if (!result.ok) {
      return res.status(400).json({ error: result.error, log: result.log });
    }
    return res.json(result);
  });

  app.post('/api/devices/batch-power', async (req, res) => {
    const deviceIds = Array.isArray(req.body?.deviceIds) ? (req.body.deviceIds as string[]) : [];
    const action = req.body?.action as PowerAction;
    const delaySeconds = Number(req.body?.delaySeconds ?? 0);

    if (deviceIds.length === 0 || deviceIds.length > 100) {
      return res.status(400).json({ error: 'Pilih minimal 1 perangkat.' });
    }
    if (!VALID_ACTIONS.includes(action)) {
      return res.status(400).json({ error: 'Aksi daya tidak valid.' });
    }

    const results = [];
    for (const id of deviceIds) {
      if (typeof id !== 'string') continue;
      const r = await executePowerAction(id, action, delaySeconds);
      results.push({ id, ok: r.ok, error: r.error });
    }
    const succeeded = results.filter((r) => r.ok).length;
    return res.json({
      ok: succeeded > 0,
      succeeded,
      failed: results.length - succeeded,
      results,
      devices: store.get().devices.map(toPublicDevice),
    });
  });

  // --- Magic Packet Preview ---
  app.get('/api/devices/:id/magic-packet', (req, res) => {
    const device = store.get().devices.find((d) => d.id === req.params.id);
    if (!device) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    const bytes = buildMagicPacketBytes(device.macAddress);
    res.json({
      macAddress: device.macAddress,
      broadcastAddress: device.broadcastAddress,
      port: device.wolPort,
      lengthBytes: bytes.length,
      hex: formatMagicPacketHex(bytes, false),
    });
  });

  // --- Agent Pairing Token Generation (plaintext returned once) ---
  app.post('/api/devices/:id/agent-token', (req, res) => {
    const device = store.get().devices.find((d) => d.id === req.params.id);
    if (!device) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    const { raw, hash, preview } = createAgentToken();
    device.agentTokenHash = hash;
    device.agentTokenPreview = preview;
    device.agentPaired = true;
    device.connectionMode = 'agent';
    store.save();
    store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: 'update_device',
      mode: 'agent',
      status: 'berhasil',
      message: `Token pairing Agen Lokal dibuat (${preview}).`,
    });
    return res.json({
      token: raw,
      preview,
      device: toPublicDevice(device),
    });
  });

  // --- Local Agent Outbound Polling API (authenticated by per-device Bearer token) ---
  app.post('/api/agent/heartbeat', (req, res) => {
    const device = findDeviceByAgentToken(store.get().devices, req.headers.authorization, verifyAgentToken);
    if (!device) return res.status(401).json({ error: 'Token agen tidak valid.' });
    const uptime = Number(req.body?.uptimeSeconds ?? 0);
    device.lastHeartbeatAt = new Date().toISOString();
    device.agentPaired = true;
    if (device.powerState === 'offline' || device.powerState === 'booting' || device.powerState === 'sleep') {
      device.powerState = 'online';
      device.pendingAction = null;
      device.pendingTargetAt = null;
    }
    if (Number.isFinite(uptime) && uptime >= 0) {
      device.uptimeSeconds = Math.floor(uptime);
    }
    store.save();
    return res.json({ ok: true, deviceId: device.id });
  });

  app.get('/api/agent/commands', (req, res) => {
    const device = findDeviceByAgentToken(store.get().devices, req.headers.authorization, verifyAgentToken);
    if (!device) return res.status(401).json({ error: 'Token agen tidak valid.' });
    const data = store.get();
    const pending = data.commands.filter((c) => c.deviceId === device.id && c.status === 'pending');
    for (const cmd of pending) {
      cmd.status = 'dispatched';
    }
    if (pending.length > 0) store.save();
    return res.json({ commands: pending });
  });

  app.post('/api/agent/commands/:cmdId/ack', (req, res) => {
    const device = findDeviceByAgentToken(store.get().devices, req.headers.authorization, verifyAgentToken);
    if (!device) return res.status(401).json({ error: 'Token agen tidak valid.' });
    const cmd = store.get().commands.find((c) => c.id === req.params.cmdId && c.deviceId === device.id);
    if (!cmd) return res.status(404).json({ error: 'Perintah tidak ditemukan.' });
    const ok = req.body?.status === 'completed';
    cmd.status = ok ? 'completed' : 'failed';
    const note = typeof req.body?.message === 'string' ? req.body.message.slice(0, 200) : 'Dikonfirmasi agen lokal.';

    if (ok && (cmd.action === 'shutdown' || cmd.action === 'force_shutdown')) {
      device.powerState = 'offline';
      device.pendingAction = null;
      device.pendingTargetAt = null;
      device.uptimeSeconds = 0;
    } else if (ok && cmd.action === 'sleep') {
      device.powerState = 'sleep';
      device.pendingAction = null;
    }

    store.save();
    store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: cmd.action,
      mode: 'agent',
      status: ok ? 'berhasil' : 'gagal',
      message: note,
      targetAddress: device.ipAddress,
    });
    return res.json({ ok: true });
  });

  // --- Schedules CRUD ---
  app.get('/api/schedules', (_req, res) => {
    res.json({ schedules: store.get().schedules });
  });

  app.post('/api/schedules', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const action = req.body?.action;
    const time = typeof req.body?.time === 'string' ? req.body.time.trim() : '';
    const days = Array.isArray(req.body?.days)
      ? req.body.days.filter((d: unknown): d is ScheduleDay => typeof d === 'string' && VALID_SCHEDULE_DAYS.includes(d as ScheduleDay))
      : [];
    const targetType = req.body?.targetType;
    const targetValue = typeof req.body?.targetValue === 'string' ? req.body.targetValue.trim() : 'all';

    if (name.length < 2) return res.status(400).json({ error: 'Nama jadwal minimal 2 karakter.' });
    if (!['wake', 'shutdown', 'sleep', 'reboot'].includes(action)) {
      return res.status(400).json({ error: 'Aksi jadwal tidak valid.' });
    }
    if (!isValidScheduleTime(time)) return res.status(400).json({ error: 'Format jam harus JJ:MM (00:00–23:59).' });
    if (days.length === 0) return res.status(400).json({ error: 'Pilih minimal 1 hari.' });
    if (!['all', 'group', 'device'].includes(targetType)) {
      return res.status(400).json({ error: 'Target jadwal tidak valid.' });
    }

    const schedule: PowerSchedule = {
      id: `sch-${crypto.randomBytes(5).toString('hex')}`,
      name,
      action,
      time,
      days,
      targetType,
      targetValue: targetType === 'all' ? 'all' : targetValue,
      enabled: true,
      lastRunAt: null,
      createdAt: new Date().toISOString(),
    };
    store.get().schedules.unshift(schedule);
    store.save();
    return res.status(201).json({ schedule });
  });

  app.patch('/api/schedules/:id', (req, res) => {
    const schedule = store.get().schedules.find((s) => s.id === req.params.id);
    if (!schedule) return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    if (typeof req.body?.enabled === 'boolean') {
      schedule.enabled = req.body.enabled;
    }
    store.save();
    return res.json({ schedule });
  });

  app.delete('/api/schedules/:id', (req, res) => {
    const data = store.get();
    const idx = data.schedules.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    const [removed] = data.schedules.splice(idx, 1);
    store.save();
    return res.json({ ok: true, id: removed.id });
  });

  // --- Activity Logs ---
  app.get('/api/logs', (_req, res) => {
    res.json({ logs: store.get().logs.slice(0, 200) });
  });

  app.delete('/api/logs', (_req, res) => {
    store.get().logs = [];
    store.save();
    return res.json({ ok: true });
  });

  // --- Settings ---
  app.patch('/api/settings', (req, res) => {
    const data = store.get();
    const port = Number(req.body?.defaultWolPort ?? data.settings.defaultWolPort);
    const delay = Number(req.body?.defaultShutdownDelaySeconds ?? data.settings.defaultShutdownDelaySeconds);
    const broadcast = typeof req.body?.defaultBroadcastAddress === 'string'
      ? req.body.defaultBroadcastAddress.trim()
      : data.settings.defaultBroadcastAddress;

    if (Number.isInteger(port) && port >= 1 && port <= 65535) {
      data.settings.defaultWolPort = port;
    }
    if (Number.isFinite(delay) && delay >= 0 && delay <= 300) {
      data.settings.defaultShutdownDelaySeconds = Math.round(delay);
    }
    if (broadcast) {
      data.settings.defaultBroadcastAddress = broadcast;
    }
    store.save();
    return res.json({
      settings: {
        ...data.settings,
        lanWolEnabled: process.env.ALLOW_LAN_WOL === 'true',
      },
    });
  });

  // --- Vite middleware in dev, static dist in production ---
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KendaliDaya server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
