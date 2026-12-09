# Docker mod for Herdr

A [Herdr](https://herdr.dev) panel that shows the Docker Compose stack of the folder you
are working in, and starts or stops it in one click.

![Docker panel](preview.png)

## Features

- Follows the focused pane: switch space or `cd` into another project and the panel shows
  that project's stack.
- Every service with a status dot (running, unhealthy, stopped) and Docker's status text.
- Clickable HTTP links for published ports (and container IPs for unpublished ones), plain
  `127.0.0.1:port` addresses for databases and other non-HTTP ports.
- Local site URLs read from the project's `.env` (`HOST_<name>=<host>` lines, port from
  `HTTPD_PORT`).
- Start / stop / restart buttons above the services (`docker compose up -d`, `stop`,
  `restart`), greyed out when they do not apply, with a
  notification when it is done or fails.
- Refreshes every 10 seconds while the window is visible.

## Install

Ask your coding agent in Herdr to add the mod from this repository's URL: it reads
`RECIPE.md` and the files, then copies `mods/docker/` into your setup.

Or by hand:

1. Copy `mods/docker/` to `~/.config/herdr-app/mods/docker/` (rename the folder if you
   already have a mod called `docker`).
2. Add it to your layout as a block, for example as one more tab next to Files and Changes:

   ```json
   { "id": "docker", "type": "block", "content": { "mod": "docker" } }
   ```

3. Run `herdr-app check ~/.config/herdr-app/mods/docker`.

## Requirements

- Docker with Compose v2 (`docker compose`).
- Linux: links open with `xdg-open`. On macOS, replace it with `open` in `main.js`.

## Good to know

- The mod runs programs on your machine: `docker`, `grep` (on the project's `.env`, only
  the `HOST_*` and `HTTPD_PORT` lines) and `xdg-open`.
- Stop keeps the containers (`stop`, not `down`) and start does not rebuild images (no
  `--build`). If your project has its own `make start` / `make stop`, they may do more.
- Links to unpublished ports use the container IP, which only works on Linux.
- The interface labels are in French.

## Files

| File | Role |
|---|---|
| `mods/docker/main.js` | The panel: loads the stack, draws it, runs start / stop |
| `mods/docker/model.js` | Turns `docker compose ps` output and `.env` into what the panel shows |
| `mods/docker/mod.json` | Mod settings (title, placement) |
| `RECIPE.md` | The brief to rebuild the mod from scratch |
