# Docker

A panel that shows the Docker Compose stack of the folder you are working in: each
service with its state and the addresses it serves, the project's local sites, and a
button to start or stop the whole stack. It follows the focused pane: switch space or
`cd` elsewhere and it shows that folder's stack.

![Docker](preview.png)

## What you see

- **Header**, 42px high, a bottom border in the theme's `border` colour:
  - "Docker" in semibold;
  - the Compose project name in a small bordered badge (10px, `muted`), when there is a stack;
  - on the right, a dot and "`running`/`total` running" (12px): green (`ansi2`) when every
    service runs, yellow (`ansi3`) when only some do, `dim` when none do;
  - then the **start / stop button**: a small bordered pill (11px). "Arrêter" in red
    (`ansi1`) when at least one container runs, "Démarrer" in green (`ansi2`) otherwise,
    "Démarrage…" / "Arrêt…" in `dim` while the command runs. Shown only when the folder has
    a Compose stack (running, stopped, or with no containers left).
- **SITES** (only when the project's `.env` has `HOST_*` lines and the web container runs):
  one row per host, a 50px name column in `dim`, then the URL as a link (`accent`).
- **SERVICES**: one row per container, in the order Compose lists them: a coloured dot
  (green running, yellow running but not healthy, `dim` stopped), the service name, and the
  Docker status on the right ("Up 45 minutes (healthy)") in the same colour. Under it, 16px
  in: its HTTP links (`accent`), and for non-HTTP ports (MySQL, Postgres, Redis…) the
  `127.0.0.1:port` address in `dim`.
- With no stack, a single line in `muted`: "Pas de stack docker compose ici",
  "Stack arrêtée (aucun conteneur)", "Aucun dossier" or Docker's own error.

The panel is a rounded (10px) block with a 1px border, on the theme's `background`.

## How it behaves

- Refreshes every 10 seconds while the window is visible, and at once when the focused
  folder changes (it shows "Chargement…" meanwhile).
- Clicking a link opens it in the browser.
- Clicking **Arrêter** runs `docker compose stop` in the folder: containers are kept, so
  the next start is quick. Clicking **Démarrer** runs `docker compose up -d`. While it runs
  the button is disabled and shows "Arrêt…" / "Démarrage…". At the end a notification says
  "Stack arrêtée" / "Stack démarrée" (success, 3 s), or the last line of Docker's error
  (error), and the panel refreshes.

## Built from

- One mod, `mods/docker/` (`mod.json`: `{ "place": "none", "title": "Docker" }`). Put it
  in a layout as a block, for example as one more tab of a right-hand tab group next to
  Files and Changes: `{ "id": "docker", "type": "block", "content": { "mod": "docker" } }`.
- `model.js`, pure functions: `parsePs` (Compose JSON, one object per line or an array),
  `label`, `parseEnv` (`HOST_*` and `HTTPD_PORT` from `.env`), `buildModel` (sites, services,
  links, addresses, running count).
- `main.js`, the view: `spaces()`, `panes()` and `focused()` for the folder and machine,
  `exec` for `docker compose ps -a --format json`, `docker inspect` (container IPs),
  `grep` on `.env`, `docker compose up -d` / `stop` (10-minute timeout) and `xdg-open`;
  `notify` for the result; `theme()` for every colour; `cx.timer.every` for the refresh.
- Programs it runs: `docker` (Compose v2), `grep`, `xdg-open`.

## Watch out

- Links open with `xdg-open`: Linux only. Use `open` on macOS.
- Ports that are not published are linked through the container IP, which only the host
  reaches on Linux (not Docker Desktop on macOS).
- Non-HTTP ports are a fixed list in `model.js` (`NOT_HTTP`): 3306, 5432, 6379, 9000,
  9300, 11211, 27017.
- The site rows assume a project convention: `HOST_<name>=<host>` lines in `.env`, served
  by the container that publishes port 80 (on `HTTPD_PORT` when set).
- Start does not rebuild images (no `--build`), and stop keeps the containers (not `down`).
  A project's own `make start` / `make stop` may differ.
- Labels are in French.
- `herdr-app check` runs without a stack, so it never draws the button: try it in the app.

## Done when

- In a folder with a running Compose stack, the panel lists every service with a green dot,
  its status and its links, and the header shows "n/n running" and a red "Arrêter".
- Clicking "Arrêter" shows "Arrêt…", then a "Stack arrêtée" notification; the dots turn
  `dim` and the button becomes a green "Démarrer".
- Clicking "Démarrer" brings the stack back and the button back to "Arrêter".
- In a folder without `compose.yml`, the panel says "Pas de stack docker compose ici" and
  shows no button.
- Focusing a pane in another project switches the panel to that project's stack.
