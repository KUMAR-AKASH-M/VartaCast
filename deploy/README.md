# VartaCast Production Deployment Notes

Templates for deploying VartaCast on a single Ubuntu VM (e.g., Oracle Cloud Always Free ARM/x86) with Caddy, systemd, MongoDB, ffmpeg, and optional coturn.

> **Important:** Do **not** commit filled `.env` files, TLS keys, or TURN secrets.

---

## 1. System Prerequisites

```bash
sudo apt-get update
sudo apt-get install -y ffmpeg caddy coturn curl git
# Install Node.js 20 LTS and MongoDB 7 per vendor repos
```

Create a dedicated non-login service user:

```bash
sudo useradd --system --home /opt/vartacast --shell /usr/sbin/nologin vartacast
sudo mkdir -p /opt/vartacast/server/uploads /var/backups/vartacast
sudo chown -R vartacast:vartacast /opt/vartacast /var/backups/vartacast
```

## 2. Install & Build App

```bash
cd /opt/vartacast/server && npm ci --omit=dev
cd /opt/vartacast/client && npm ci && npm run build
```

### Local Transcription (faster-whisper, default)

VartaCast transcribes locally on CPU (`int8`, VAD filtering enabled) using [faster-whisper](https://github.com/SYSTRAN/faster-whisper). No API key is required, and no mock transcripts or mock show notes are ever generated.

```bash
sudo apt-get install -y python3-venv
sudo -u vartacast python3 -m venv /opt/vartacast/venv
sudo -u vartacast /opt/vartacast/venv/bin/pip install --upgrade pip
sudo -u vartacast /opt/vartacast/venv/bin/pip install -r /opt/vartacast/server/requirements.txt
```

Set in `/opt/vartacast/server/.env`:
- `PYTHON_BIN=/opt/vartacast/venv/bin/python` (defaults to `python3`)
- `WHISPER_MODEL=small` (default; downloads **~486 MB / 464 MiB** from Hugging Face on first run)
- `WHISPER_LANGUAGE=` (optional ISO code such as `en`; leave blank for auto-detect)
- `OPENAI_API_KEY=` (optional fallback for transcription if local Whisper fails, and for LLM-written show notes; when unset, show notes are generated extractively from the real transcript)

Resource & systemd notes:
- **RAM:** Allow roughly **1–1.5 GB** of available RAM headroom for `WHISPER_MODEL=small` (`cpu`, `int8`). On tighter VMs, set `WHISPER_MODEL=base` (~148 MB download) or `WHISPER_MODEL=tiny` (~78 MB download).
- **Model cache under `ProtectSystem=strict`:** `vartacast-server.service` restricts writes to `ReadWritePaths`. Ensure the Hugging Face cache directory (e.g., `/opt/vartacast/.cache` or a custom `HF_HOME`) is writable by the `vartacast` user, or pre-download the model once as `vartacast` before starting the service.
- **No mock fallback:** If local `faster-whisper` is unavailable/fails and `OPENAI_API_KEY` is not set, transcription returns an error telling the operator to install `server/requirements.txt`.

Copy env files from [env.production.example](./env.production.example), fill real secrets, and lock permissions:

```bash
sudo chmod 600 /opt/vartacast/server/.env /opt/vartacast/client/.env.production
sudo chown vartacast:vartacast /opt/vartacast/server/.env /opt/vartacast/client/.env.production
```

## 3. Reverse Proxy & Services

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy

sudo cp deploy/systemd/vartacast-server.service /etc/systemd/system/
sudo cp deploy/systemd/vartacast-client.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now vartacast-server vartacast-client
```

Verify health:

```bash
curl -fsS http://127.0.0.1:5000/api/health
# Expect: {"status":"ok","db":"connected"}
```

Google OAuth Console checklist:
- Add `https://app.example.com` to **Authorized JavaScript origins** and **Authorized redirect URIs**.

---

## 4. Automated Backups (MongoDB + Uploads)

Daily MongoDB dump via cron (`/etc/cron.d/vartacast-backup`):

```cron
0 3 * * * vartacast mongodump --uri="mongodb://127.0.0.1:27017/vartacast" --archive=/var/backups/vartacast/mongo-$(date +\%F).gz --gzip && find /var/backups/vartacast -name 'mongo-*.gz' -mtime +14 -delete
```

Notes:
- Keep recording masters (`server/uploads`) on a persistent volume and mirror periodically to off-box object storage (`rclone sync` to Backblaze B2 / S3 / OCI Object Storage) once storage grows.
- Test restoring a dump to a scratch database at least once before relying on backups.

---

## 5. Disk-Usage Alert & Log Hygiene

Recordings consume disk quickly. Add an hourly disk alert script (`/usr/local/bin/vartacast-disk-alert.sh`):

```bash
#!/usr/bin/env bash
set -euo pipefail
THRESHOLD=80
USAGE=$(df -P /opt/vartacast/server/uploads | awk 'NR==2 { gsub("%","",$5); print $5 }')
if [ "$USAGE" -ge "$THRESHOLD" ]; then
  logger -t vartacast-disk-alert "WARNING: uploads volume at ${USAGE}% (threshold ${THRESHOLD}%)"
  # Optional webhook (Slack / Discord / ntfy):
  # curl -fsS -X POST -d "VartaCast disk alert: ${USAGE}% used" "$ALERT_WEBHOOK_URL"
fi
```

Cron entry (`/etc/cron.d/vartacast-disk-alert`):

```cron
0 * * * * root /usr/local/bin/vartacast-disk-alert.sh
```

Limit journald size so logs cannot fill the boot disk (`/etc/systemd/journald.conf.d/vartacast.conf`):

```ini
[Journal]
SystemMaxUse=500M
MaxRetentionSec=14day
```

---

## 6. Firewall Checklist

Allow inbound:
- `80/tcp`, `443/tcp`, `443/udp` (Caddy HTTP/HTTPS/HTTP3)
- `3478/tcp`, `3478/udp`, `5349/tcp`, `49152-65535/udp` (coturn, if enabled)

Keep **private / localhost-only**:
- `5000/tcp` (Express API — Caddy proxies to `127.0.0.1:5000`)
- `3000/tcp` (Next.js — Caddy proxies to `127.0.0.1:3000`)
- `27017/tcp` (MongoDB)
