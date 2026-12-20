import type { ComputerDevice } from './types';

function escapeSingleQuote(value: string): string {
  return value.replace(/'/g, "'\"'\"'");
}

function escapePowerShellSingleQuote(value: string): string {
  return value.replace(/'/g, "''");
}

export function generateWindowsAgentScript(serverUrl: string, device: ComputerDevice, tokenPlaceholder: string): string {
  const safeUrl = escapePowerShellSingleQuote(serverUrl.replace(/\/+$/, ''));
  const safeId = escapePowerShellSingleQuote(device.id);
  const safeToken = escapePowerShellSingleQuote(tokenPlaceholder);

  return `# KendaliDaya Local Agent — Windows PowerShell
# Perangkat : ${device.name} (${device.macAddress})
# Simpan sebagai: kendalidaya-agent.ps1
# Jalankan sebagai Administrator atau Task Scheduler saat startup

$ServerUrl = '${safeUrl}'
$DeviceId  = '${safeId}'
$Token     = '${safeToken}'
$Headers   = @{ 'Authorization' = "Bearer $Token" }

Write-Host "Agen KendaliDaya aktif untuk $DeviceId -> $ServerUrl"

while ($true) {
  try {
    Invoke-RestMethod -Method Post -Uri "$ServerUrl/api/agent/heartbeat" -Headers $Headers \`
      -ContentType 'application/json' \`
      -Body (@{ os = 'Windows'; uptimeSeconds = [int]((Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime).TotalSeconds } | ConvertTo-Json) | Out-Null

    $Resp = Invoke-RestMethod -Method Get -Uri "$ServerUrl/api/agent/commands" -Headers $Headers
    foreach ($Cmd in $Resp.commands) {
      $Delay = if ($Cmd.delaySeconds) { [int]$Cmd.delaySeconds } else { 0 }
      $ResultStatus = 'completed'
      $Note = 'Perintah diterima oleh Windows Agent'

      switch ($Cmd.action) {
        'shutdown'       { shutdown.exe /s /t $Delay /c "Dimatikan dari KendaliDaya" }
        'force_shutdown' { shutdown.exe /s /f /t $Delay /c "Dimatikan paksa dari KendaliDaya" }
        'reboot'         { shutdown.exe /r /t $Delay /c "Dimulai ulang dari KendaliDaya" }
        'sleep'          { rundll32.exe powrprof.dll,SetSuspendState 0,1,0 }
        'cancel'         { shutdown.exe /a }
        default          { $ResultStatus = 'failed'; $Note = "Aksi tidak dikenali: $($Cmd.action)" }
      }

      Invoke-RestMethod -Method Post -Uri "$ServerUrl/api/agent/commands/$($Cmd.id)/ack" -Headers $Headers \`
        -ContentType 'application/json' \`
        -Body (@{ status = $ResultStatus; message = $Note } | ConvertTo-Json) | Out-Null
    }
  } catch {
    Write-Warning "Gagal menghubungi server: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds 5
}
`;
}

export function generateLinuxAgentScript(serverUrl: string, device: ComputerDevice, tokenPlaceholder: string): string {
  const safeUrl = escapeSingleQuote(serverUrl.replace(/\/+$/, ''));
  const safeToken = escapeSingleQuote(tokenPlaceholder);

  return `#!/usr/bin/env bash
# KendaliDaya Local Agent — Linux / macOS
# Perangkat : ${device.name} (${device.macAddress})
# Simpan sebagai: kendalidaya-agent.sh && chmod +x kendalidaya-agent.sh
# Membutuhkan: curl, jq, dan akses sudo untuk shutdown/reboot

SERVER_URL='${safeUrl}'
TOKEN='${safeToken}'

echo "Agen KendaliDaya aktif -> $SERVER_URL"

while true; do
  UPTIME=$(awk '{print int($1)}' /proc/uptime 2>/dev/null || echo 0)
  curl -fsS -X POST "$SERVER_URL/api/agent/heartbeat" \\
    -H "Authorization: Bearer $TOKEN" \\
    -H "Content-Type: application/json" \\
    -d "{\\"uptimeSeconds\\": $UPTIME}" >/dev/null || true

  RESP=$(curl -fsS -H "Authorization: Bearer $TOKEN" "$SERVER_URL/api/agent/commands" || echo '{"commands":[]}')
  echo "$RESP" | jq -c '.commands[]?' | while read -r CMD; do
    ID=$(echo "$CMD" | jq -r '.id')
    ACTION=$(echo "$CMD" | jq -r '.action')
    DELAY=$(echo "$CMD" | jq -r '.delaySeconds // 0')
    STATUS="completed"
    MSG="Dijalankan oleh Linux Agent"

    case "$ACTION" in
      shutdown)       sudo shutdown -h "+$(( (DELAY + 59) / 60 ))" "Dimatikan dari KendaliDaya" ;;
      force_shutdown) sudo shutdown -h now "Dimatikan paksa dari KendaliDaya" ;;
      reboot)         sudo shutdown -r now "Dimulai ulang dari KendaliDaya" ;;
      sleep)          sudo systemctl suspend ;;
      cancel)         sudo shutdown -c ;;
      *)              STATUS="failed"; MSG="Aksi tidak dikenali: $ACTION" ;;
    esac

    curl -fsS -X POST "$SERVER_URL/api/agent/commands/$ID/ack" \\
      -H "Authorization: Bearer $TOKEN" \\
      -H "Content-Type: application/json" \\
      -d "{\\"status\\":\\"$STATUS\\",\\"message\\":\\"$MSG\\"}" >/dev/null || true
  done
  sleep 5
done
`;
}

export function generateBridgeNodeScript(serverUrl: string, tokenPlaceholder: string): string {
  const safeUrl = serverUrl.replace(/\/+$/, '').replace(/'/g, "\\'");
  const safeToken = tokenPlaceholder.replace(/'/g, "\\'");

  return `// KendaliDaya LAN WoL Bridge (Node.js 18+)
// Jalankan pada 1 komputer/Raspberry Pi yang selalu menyala di jaringan LAN kantor.
// Fungsinya: meneruskan paket Wake-on-LAN (UDP broadcast) untuk menghidupkan PC lain.

import dgram from 'node:dgram';

const SERVER_URL = '${safeUrl}';
const TOKEN = '${safeToken}';

function sendMagicPacket(mac, broadcast = '255.255.255.255', port = 9) {
  return new Promise((resolve, reject) => {
    const clean = mac.replace(/[^0-9A-Fa-f]/g, '');
    if (clean.length !== 12) return reject(new Error('MAC tidak valid'));
    const macBuf = Buffer.from(clean, 'hex');
    const packet = Buffer.alloc(6 + 16 * 6, 0xff);
    for (let i = 0; i < 16; i++) macBuf.copy(packet, 6 + i * 6);

    const socket = dgram.createSocket('udp4');
    socket.once('error', (err) => { socket.close(); reject(err); });
    socket.bind(() => {
      socket.setBroadcast(true);
      socket.send(packet, 0, packet.length, port, broadcast, (err) => {
        socket.close();
        if (err) reject(err);
        else resolve();
      });
    });
  });
}

async function poll() {
  try {
    await fetch(SERVER_URL + '/api/agent/heartbeat', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uptimeSeconds: Math.floor(process.uptime()) }),
    });
    const res = await fetch(SERVER_URL + '/api/agent/commands', {
      headers: { Authorization: 'Bearer ' + TOKEN },
    });
    const { commands = [] } = await res.json();
    for (const cmd of commands) {
      if (cmd.action === 'wake' && cmd.targetMac) {
        await sendMagicPacket(cmd.targetMac, cmd.targetBroadcast || '255.255.255.255', cmd.targetPort || 9);
        await fetch(SERVER_URL + '/api/agent/commands/' + cmd.id + '/ack', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'completed', message: 'Magic Packet terkirim ke ' + cmd.targetMac }),
        });
      }
    }
  } catch (err) {
    console.error('Bridge error:', err.message);
  }
}

console.log('KendaliDaya LAN WoL Bridge berjalan...');
setInterval(poll, 5000);
poll();
`;
}
