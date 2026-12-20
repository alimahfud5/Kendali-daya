import dgram from 'node:dgram';
import crypto from 'node:crypto';
import type { ActivityLogEntry, PowerAction, PowerState, QueuedAgentCommand } from '../src/shared/types.js';
import { buildMagicPacketBytes, formatMagicPacketHex } from '../src/shared/wol.js';
import { canPerformAction } from '../src/shared/validation.js';
import { store, toPublicDevice, type StoredDevice } from './store.js';

const pendingTimers = new Map<string, NodeJS.Timeout>();

function clearDeviceTimer(deviceId: string): void {
  const existing = pendingTimers.get(deviceId);
  if (existing) {
    clearTimeout(existing);
    pendingTimers.delete(deviceId);
  }
}

export function sendUdpMagicPacket(mac: string, broadcast: string, port: number): Promise<string> {
  const packet = buildMagicPacketBytes(mac);
  const hexPreview = formatMagicPacketHex(packet, true);
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', (err) => {
      socket.close();
      reject(err);
    });
    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        const buf = Buffer.from(packet);
        socket.send(buf, 0, buf.length, port, broadcast, (err) => {
          socket.close();
          if (err) reject(err);
          else resolve(hexPreview);
        });
      } catch (err) {
        socket.close();
        reject(err);
      }
    });
  });
}

export interface PowerExecutionResult {
  ok: boolean;
  error?: string;
  device?: ReturnType<typeof toPublicDevice>;
  log?: ActivityLogEntry;
  magicPacketHex?: string;
  queuedCommand?: QueuedAgentCommand;
}

export async function executePowerAction(
  deviceId: string,
  action: PowerAction,
  delaySecondsRaw = 0
): Promise<PowerExecutionResult> {
  const data = store.get();
  const device = data.devices.find((d) => d.id === deviceId);
  if (!device) {
    return { ok: false, error: 'Perangkat tidak ditemukan.' };
  }

  if (!canPerformAction(device.powerState, action)) {
    return {
      ok: false,
      error: `Aksi "${action}" tidak dapat dilakukan saat status perangkat sedang "${device.powerState}".`,
    };
  }

  const delaySeconds = Math.max(0, Math.min(300, Math.round(Number(delaySecondsRaw) || 0)));
  const nowIso = new Date().toISOString();

  // Cancel any scheduled transition
  if (action === 'cancel') {
    clearDeviceTimer(device.id);
    const prevWasBooting = device.powerState === 'booting';
    device.powerState = prevWasBooting ? 'offline' : 'online';
    device.pendingAction = null;
    device.pendingTargetAt = null;
    device.lastPowerChangeAt = nowIso;

    // Mark queued pending commands cancelled
    for (const cmd of data.commands) {
      if (cmd.deviceId === device.id && cmd.status === 'pending') {
        cmd.status = 'completed';
      }
    }

    if (device.agentPaired) {
      data.commands.push({
        id: `cmd-${crypto.randomBytes(5).toString('hex')}`,
        deviceId: device.id,
        action: 'cancel',
        delaySeconds: 0,
        createdAt: nowIso,
        status: 'pending',
      });
    }

    store.save();
    const log = store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: 'cancel',
      mode: device.connectionMode,
      status: 'dibatalkan',
      message: 'Transisi daya dibatalkan oleh operator.',
      targetAddress: device.ipAddress,
    });
    return { ok: true, device: toPublicDevice(device), log };
  }

  // Wake-on-LAN (Hidupkan)
  if (action === 'wake') {
    const packetBytes = buildMagicPacketBytes(device.macAddress);
    const magicPacketHex = formatMagicPacketHex(packetBytes, true);
    let dispatchedUdp = false;
    let udpError: string | null = null;

    if (device.connectionMode === 'lan_direct' && process.env.ALLOW_LAN_WOL === 'true') {
      try {
        await sendUdpMagicPacket(device.macAddress, device.broadcastAddress, device.wolPort);
        dispatchedUdp = true;
      } catch (err) {
        udpError = err instanceof Error ? err.message : 'Gagal mengirim paket UDP.';
      }
    }

    // Queue WoL command to any paired LAN Bridge agent (any device with agentPaired that acts as relay)
    let queuedCommand: QueuedAgentCommand | undefined;
    const bridgeDevices = data.devices.filter((d) => d.agentPaired && d.id !== device.id);
    if (device.connectionMode === 'agent' && bridgeDevices.length > 0) {
      queuedCommand = {
        id: `cmd-${crypto.randomBytes(5).toString('hex')}`,
        deviceId: bridgeDevices[0].id,
        action: 'wake',
        delaySeconds: 0,
        targetMac: device.macAddress,
        targetBroadcast: device.broadcastAddress,
        targetPort: device.wolPort,
        createdAt: nowIso,
        status: 'pending',
      };
      data.commands.push(queuedCommand);
    }

    device.wolPacketCount += 1;
    clearDeviceTimer(device.id);

    if (udpError) {
      store.save();
      const log = store.addLog({
        deviceId: device.id,
        deviceName: device.name,
        action: 'wake',
        mode: device.connectionMode,
        status: 'gagal',
        message: `Gagal mengirim paket Wake-on-LAN: ${udpError}`,
        magicPacketHex,
        targetAddress: `${device.broadcastAddress}:${device.wolPort}`,
      });
      return { ok: false, error: udpError, device: toPublicDevice(device), log, magicPacketHex };
    }

    const demoTransitionMs = 2400;
    device.powerState = 'booting';
    device.pendingAction = 'wake';
    device.pendingTargetAt = new Date(Date.now() + demoTransitionMs).toISOString();
    device.lastPowerChangeAt = nowIso;
    store.save();

    if (device.connectionMode === 'demo' || dispatchedUdp) {
      const timer = setTimeout(() => {
        const current = store.get().devices.find((d) => d.id === device.id);
        if (!current || current.powerState !== 'booting') return;
        current.powerState = 'online';
        current.pendingAction = null;
        current.pendingTargetAt = null;
        current.uptimeSeconds = 5;
        current.lastHeartbeatAt = new Date().toISOString();
        current.lastPowerChangeAt = new Date().toISOString();
        pendingTimers.delete(device.id);
        store.addLog({
          deviceId: current.id,
          deviceName: current.name,
          action: 'wake',
          mode: current.connectionMode,
          status: 'berhasil',
          message: dispatchedUdp
            ? `Magic Packet UDP terkirim ke ${current.broadcastAddress}:${current.wolPort} — perangkat aktif.`
            : `Komputer berhasil dinyalakan (simulasi WoL 102 byte ke ${current.broadcastAddress}:${current.wolPort}).`,
          magicPacketHex,
          targetAddress: `${current.broadcastAddress}:${current.wolPort}`,
        });
      }, demoTransitionMs);
      pendingTimers.set(device.id, timer);
    }

    const status = queuedCommand ? 'antre' : 'proses';
    const message = dispatchedUdp
      ? `Magic Packet UDP (102 byte) dikirim ke ${device.broadcastAddress}:${device.wolPort}.`
      : queuedCommand
      ? `Perintah Wake-on-LAN diantrekan ke Agen Jembatan (${bridgeDevices[0].name}).`
      : `Magic Packet Wake-on-LAN (102 byte) dibuat & disimulasikan ke ${device.broadcastAddress}:${device.wolPort}.`;

    const log = store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: 'wake',
      mode: device.connectionMode,
      status,
      message,
      magicPacketHex,
      targetAddress: `${device.broadcastAddress}:${device.wolPort}`,
    });

    return { ok: true, device: toPublicDevice(device), log, magicPacketHex, queuedCommand };
  }

  // Shutdown, Force Shutdown, Reboot, Sleep
  clearDeviceTimer(device.id);

  let queuedCommand: QueuedAgentCommand | undefined;
  if (device.agentPaired) {
    queuedCommand = {
      id: `cmd-${crypto.randomBytes(5).toString('hex')}`,
      deviceId: device.id,
      action,
      delaySeconds,
      createdAt: nowIso,
      status: 'pending',
    };
    data.commands.push(queuedCommand);
  }

  const transitionState: PowerState = action === 'reboot' ? 'rebooting' : 'shutting_down';
  const effectiveMs =
    device.connectionMode === 'demo'
      ? Math.min(Math.max(delaySeconds, 2), 15) * 1000
      : Math.max(delaySeconds, 1) * 1000;

  device.powerState = action === 'sleep' ? 'sleep' : transitionState;
  device.pendingAction = action === 'sleep' ? null : action;
  device.pendingTargetAt = action === 'sleep' ? null : new Date(Date.now() + effectiveMs).toISOString();
  device.lastPowerChangeAt = nowIso;
  if (action === 'sleep') {
    store.save();
    const log = store.addLog({
      deviceId: device.id,
      deviceName: device.name,
      action: 'sleep',
      mode: device.connectionMode,
      status: queuedCommand ? 'antre' : 'berhasil',
      message: queuedCommand
        ? 'Perintah mode tidur dikirim ke antrean agen lokal.'
        : 'Perangkat masuk ke mode tidur hemat daya (simulasi).',
      targetAddress: device.ipAddress,
    });
    return { ok: true, device: toPublicDevice(device), log, queuedCommand };
  }

  store.save();

  if (device.connectionMode === 'demo' || !device.agentPaired) {
    const timer = setTimeout(() => {
      const current = store.get().devices.find((d) => d.id === device.id);
      if (!current) return;
      if (action === 'reboot' && current.powerState === 'rebooting') {
        current.powerState = 'booting';
        current.pendingAction = 'wake';
        current.pendingTargetAt = new Date(Date.now() + 2000).toISOString();
        store.save();
        const rebootDone = setTimeout(() => {
          const inner = store.get().devices.find((d) => d.id === device.id);
          if (!inner || inner.powerState !== 'booting') return;
          inner.powerState = 'online';
          inner.pendingAction = null;
          inner.pendingTargetAt = null;
          inner.uptimeSeconds = 4;
          inner.lastHeartbeatAt = new Date().toISOString();
          inner.lastPowerChangeAt = new Date().toISOString();
          pendingTimers.delete(device.id);
          store.addLog({
            deviceId: inner.id,
            deviceName: inner.name,
            action: 'reboot',
            mode: inner.connectionMode,
            status: 'berhasil',
            message: 'Komputer selesai dimulai ulang dan kembali aktif.',
            targetAddress: inner.ipAddress,
          });
        }, 2000);
        pendingTimers.set(device.id, rebootDone);
        return;
      }

      if (current.powerState === 'shutting_down') {
        current.powerState = 'offline';
        current.pendingAction = null;
        current.pendingTargetAt = null;
        current.uptimeSeconds = 0;
        current.lastPowerChangeAt = new Date().toISOString();
        pendingTimers.delete(device.id);
        store.addLog({
          deviceId: current.id,
          deviceName: current.name,
          action,
          mode: current.connectionMode,
          status: 'berhasil',
          message:
            action === 'force_shutdown'
              ? 'Komputer dimatikan paksa (simulasi).'
              : 'Komputer dimatikan dengan aman (simulasi).',
          targetAddress: current.ipAddress,
        });
      }
    }, Math.max(1800, device.connectionMode === 'demo' ? Math.min(Math.max(delaySeconds, 2), 6) * 1000 : 2500));
    pendingTimers.set(device.id, timer);
  }

  const labelMap: Record<string, string> = {
    shutdown: delaySeconds > 0 ? `Perintah matikan dalam ${delaySeconds} detik` : 'Perintah matikan normal',
    force_shutdown: 'Perintah matikan paksa',
    reboot: 'Perintah mulai ulang',
  };

  const log = store.addLog({
    deviceId: device.id,
    deviceName: device.name,
    action,
    mode: device.connectionMode,
    status: queuedCommand ? 'antre' : 'proses',
    message: queuedCommand
      ? `${labelMap[action]} masuk antrean Agen Lokal.`
      : `${labelMap[action]} sedang diproses (mode simulasi).`,
    targetAddress: device.ipAddress,
  });

  return { ok: true, device: toPublicDevice(device), log, queuedCommand };
}

export function findDeviceByAgentToken(devices: StoredDevice[], authHeader: string | undefined, verifyFn: (raw: string, hash: string | null) => boolean): StoredDevice | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return devices.find((d) => verifyFn(token, d.agentTokenHash)) ?? null;
}
