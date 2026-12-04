import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, panes, focused, exec, theme, window, checking, notify } from "herdr";
import { parsePs, parseEnv, buildModel, label } from "./model.js";

// The folder of the active space (focused pane's folder, else the space's).
function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on: space?.machine ?? null };
}

async function load({ cwd, on }) {
  const ps = await exec("docker", ["compose", "ps", "-a", "--format", "json"], { cwd, on });
  if (ps.code !== 0) return { note: /no configuration file/i.test(ps.stderr) ? "Pas de stack docker compose ici" : ps.stderr.trim().split("\n").pop() };
  const containers = parsePs(ps.stdout);
  if (!containers.length) return { note: "Stack arrêtée (aucun conteneur)", stopped: true };
  const ids = containers.filter((c) => c.State === "running").map((c) => c.ID);
  const ips = {};
  if (ids.length) {
    const r = await exec("docker", ["inspect", "-f", "{{.Id}} {{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}", ...ids], { on });
    for (const [id, ip] of r.stdout.trim().split("\n").map((l) => l.split(" "))) if (ip) ips[id.slice(0, 12)] = ip;
  }
  const dir = label(containers[0].Labels, "com.docker.compose.project.working_dir");
  // Only the HOST_* and HTTPD_PORT lines are read from .env.
  const env = dir ? await exec("grep", ["-sE", "^(HOST_|HTTPD_PORT)", ".env"], { cwd: dir, on }) : null;
  return { model: buildModel(containers, ips, parseEnv(env?.stdout ?? "")) };
}

export default class Docker extends View {
  init(_props, cx) {
    this.model = null; this.note = null; this.key = null; this.stack = false; this.busy = null;
    if (checking()) return;
    cx.timer.every(10000, (cx) => { if (window()?.visible !== false) this.refresh(cx); });
  }

  refresh(cx) {
    const loc = location(), key = JSON.stringify(loc);
    if (!loc.cwd) { this.model = null; this.note = "Aucun dossier"; return cx.notify(); }
    cx.spawn(async (cx) => {
      let r;
      try { r = await load(loc); } catch (e) { r = { note: `docker indisponible : ${e}` }; }
      if (key !== this.key) return;
      this.model = r.model ?? null; this.note = r.note ?? null; this.stack = Boolean(r.model || r.stopped);
      cx.notify();
    });
  }

  // up: `docker compose up -d`; else `docker compose stop` (containers kept, restart is quick).
  toggle(cx, up) {
    const loc = location();
    if (this.busy || !loc.cwd) return;
    this.busy = up ? "Démarrage…" : "Arrêt…"; cx.notify();
    cx.spawn(async (cx) => {
      const args = up ? ["compose", "up", "-d"] : ["compose", "stop"];
      let r;
      try { r = await exec("docker", args, { cwd: loc.cwd, on: loc.on, timeout: 600000 }); } catch (e) { r = { code: -1, stderr: String(e) }; }
      if (r.code !== 0) notify({ title: up ? "Démarrage de la stack impossible" : "Arrêt de la stack impossible", body: r.stderr.trim().split("\n").pop(), level: "error" });
      else notify({ title: up ? "Stack démarrée" : "Stack arrêtée", level: "success", timeout: 3000 });
      this.busy = null;
      this.refresh(cx);
    });
  }

  render(cx) {
    const key = JSON.stringify(location());
    if (key !== this.key) { this.key = key; this.model = null; this.stack = false; this.note = "Chargement…"; if (!checking()) this.refresh(cx); }
    const t = theme(), m = this.model;
    const color = (s) => s.state !== "running" ? t.dim : s.health && s.health !== "healthy" ? t.ansi3 : t.ansi2;
    const dot = (c) => div().size(8).flex_none().rounded(4).bg(c);
    // shortcut: xdg-open is Linux only, swap for `open` on macOS.
    const link = (id, url) => div().id(id).truncate().text_color(t.accent).hover((s) => s.underline())
      .on_click(() => exec("xdg-open", [url])).child(url);
    const heading = (text) => div().text_size(11).text_color(t.dim).pb(4).child(text);
    const all = m ? m.running === m.services.length : false;
    const up = Boolean(m?.running);
    const button = div().id("docker-toggle").flex_none().px(8).py(2).rounded(5).border_1().text_size(11)
      .border_color(this.busy ? t.border : up ? t.ansi1 : t.ansi2).text_color(this.busy ? t.dim : up ? t.ansi1 : t.ansi2)
      .when(!this.busy, (e) => e.hover((s) => s.bg(t.border)).on_click((_e, cx) => this.toggle(cx, !up)))
      .child(this.busy ?? (up ? "Arrêter" : "Démarrer"));

    return v_flex().id("docker").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().child("Docker"))
        .when(Boolean(m?.project), (e) => e.child(div().px(5).py(1).rounded(4).border_1().border_color(t.border).text_size(10).text_color(t.muted).child(m.project)))
        .child(div().flex_1())
        .when(Boolean(m), (e) => e.child(h_flex().gap(6).items_center().text_size(12).text_color(all ? t.ansi2 : t.muted)
          .child(dot(all ? t.ansi2 : m.running ? t.ansi3 : t.dim)).child(`${m.running}/${m.services.length} running`)))
        .when(this.stack, (e) => e.child(button)))
      .when(!m, (e) => e.child(div().p(14).text_color(t.muted).child(this.note ?? "")))
      .when(Boolean(m), (e) => e
        .child(v_flex().id("docker-body").flex_1().min_h(0).overflow_y_scroll().p(14).gap(14)
          .when(m.sites.length > 0, (e) => e.child(v_flex().gap(4).text_size(12)
            .child(heading("SITES"))
            .children(m.sites.map((s) => h_flex().gap(8).items_center()
              .child(div().w(50).flex_none().text_color(t.dim).child(s.name))
              .child(link(`site-${s.name}`, s.url))))))
          .child(v_flex().gap(2)
            .child(heading("SERVICES"))
            .children(m.services.map((s) => v_flex().id(`svc-${s.name}`).py(5).gap(2)
              .child(h_flex().gap(8).items_center()
                .child(dot(color(s)))
                .child(div().flex_1().min_w(0).truncate().child(s.name))
                .child(div().flex_none().text_size(11).text_color(color(s)).child(s.status ?? s.state)))
              .children(s.links.map((url, i) => div().pl(16).text_size(12).child(link(`${s.name}-link-${i}`, url))))
              .children(s.addresses.map((a) => div().pl(16).text_size(11).text_color(t.dim).child(a))))))));
  }
}
