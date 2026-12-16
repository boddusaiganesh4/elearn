# Running eLearn for real (no Docker)

Everything here is a template. Nothing in it is used by the tests or by `npm start`, and it has not yet been run on a real server:
read each step before you run it.

| File | What it is for |
|---|---|
| `Caddyfile` | HTTPS in front of the four public addresses. Caddy fetches and renews the certificates itself. |
| `elearn.env.example` | The secrets and addresses, in one file. Copy it, fill it in, never commit the copy. |
| `systemd/` | Linux: one unit per service, plus a nightly backup timer. |
| `windows/install-tasks.ps1` | Windows: start everything at boot and back up every night with Task Scheduler. |

Check the machine at any time with `npm run doctor` (it reads settings but never prints a secret, and exits with 1 only when something is broken).

## What is public and what is not

| Service | Port | Public? |
|---|---|---|
| Learner app (static files) | none, Caddy serves `services/learner/dist` | yes, `APP_DOMAIN` |
| Studio (teachers, sign-in, learner events) | 8102 | yes, `STUDIO_DOMAIN` |
| Registry (chapter packs) | 8103 | yes, `REGISTRY_DOMAIN` |
| Tutor gateway | 8104 | yes, `TUTOR_DOMAIN` |
| Pipeline | 8101 | **no**, only the studio calls it |

`GET /v1/metrics` exists on every service. It holds counters only (request counts, timings and a few totals, never a name, email or id) and the Caddyfile answers 404 for it on the public addresses. Read it on the machine itself (`curl http://127.0.0.1:8103/v1/metrics`) or point a Prometheus on the same machine at the four local ports.

## Linux (systemd + Caddy)

Needs Node 20.6+ (for `--env-file`), Python 3.11+, `ffmpeg` and Caddy.

```sh
# 1. Code and Python/Node dependencies in /opt/elearn, owned by the user that will run them
sudo useradd --system --home /opt/elearn elearn
sudo git clone <your repository> /opt/elearn
sudo chown -R elearn /opt/elearn
cd /opt/elearn
sudo -u elearn -H node scripts/setup.mjs --skip-build

# 2. Build both web apps with the PUBLIC addresses (they are baked in at build time).
#    Without NEXT_PUBLIC_LEARNER_ORIGIN the QR codes on class cards and handouts point at localhost.
sudo -u elearn -H env VITE_REGISTRY_URL=https://packs.example.school VITE_TUTOR_URL=https://tutor.example.school \
  VITE_EVENTS_URL=https://studio.example.school npm --prefix services/learner run build
sudo -u elearn -H env NEXT_PUBLIC_LEARNER_ORIGIN=https://learn.example.school npm --prefix services/studio run build

# 3. Settings
sudo mkdir -p /etc/elearn /var/lib/elearn /var/backups/elearn
sudo cp deploy/elearn.env.example /etc/elearn/elearn.env
sudoedit /etc/elearn/elearn.env          # tokens, domains, admin account, Gemini keys, mail
sudo chown root:elearn /etc/elearn/elearn.env && sudo chmod 640 /etc/elearn/elearn.env
sudo chown -R elearn /var/lib/elearn /var/backups/elearn

# 4. Services and nightly backup
sudo cp deploy/systemd/* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now elearn-registry elearn-tutor-gateway elearn-pipeline elearn-studio elearn-backup.timer

# 5. HTTPS (Caddy reads the four domain names from the same env file)
sudo systemctl edit caddy      # add:  [Service]  EnvironmentFile=/etc/elearn/elearn.env
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy

# 6. Check
sudo -u elearn node --env-file=/etc/elearn/elearn.env scripts/doctor.mjs
```

Logs: `journalctl -u elearn-studio -f` (each service writes one JSON line per request, with no personal data).

## Windows (Task Scheduler)

```powershell
npm run setup
# for a real address, rebuild both web apps with the same VITE_* and NEXT_PUBLIC_LEARNER_ORIGIN values as in step 2 above,
# then in an elevated PowerShell:
powershell -ExecutionPolicy Bypass -File deploy\windows\install-tasks.ps1
```

This registers `eLearn services` (runs `scripts/dev.mjs all` at boot, restarts it if it stops) and `eLearn nightly backup` (02:30). Put the settings in the root `.env`. For HTTPS on Windows, install Caddy and run `caddy run --config deploy\Caddyfile`, or put the machine behind any other HTTPS proxy.

## Backups

`scripts/backup.mjs` copies the registry packs, the studio database and the pipeline drafts into `<BACKUP_DIR>/<timestamp>/` and keeps the newest `BACKUP_KEEP` (default 14). It never touches folders it did not make. For a perfectly consistent copy stop the services first. Copy the backup folder off the machine too (another disk, or `rclone`/`rsync` to storage you control): a backup on the same disk does not survive the disk.

Restore: stop the services, copy the three folders from a backup into `DATA_ROOT` (`data/` on a laptop), start the services.

## Android app

The Android wrapper needs `https://<APP_DOMAIN>/.well-known/assetlinks.json` to prove the app and the site belong together. Put that file in `services/learner/public/.well-known/` before the build; the Caddyfile already serves the folder.
