// Turns `docker compose ps -a --format json`, the container IPs and the
// project's `.env` HOST_* lines into what the Docker panel shows.

// Published ports that are not HTTP: shown as host:port, not as a link.
const NOT_HTTP = new Set([3306, 5432, 6379, 9000, 9300, 11211, 27017]);

export function parsePs(stdout) {
  const text = stdout.trim();
  if (!text) return [];
  // Compose prints one object per line (v2.21+), older versions an array.
  return text.startsWith("[") ? JSON.parse(text) : text.split("\n").map((l) => JSON.parse(l));
}

// "starter_php:8.4" → "8.4"; no tag (or a registry port only, "host:5000/img") → null.
export function imageTag(image) {
  const tag = (image ?? "").split("/").pop().split(":")[1];
  return tag && tag !== "latest" ? tag.split("@")[0] : null;
}

export function label(labels, key) {
  return (labels ?? "").split(",").find((l) => l.startsWith(`${key}=`))?.slice(key.length + 1) ?? null;
}

// `.env` lines → { hosts: [["instit", "www.example.dpdev"]], httpPort: 8000 }.
export function parseEnv(env) {
  const vars = env.split("\n").map((l) => l.match(/^(\w+)\s*=\s*['"]?([^'"\s#]+)/)).filter(Boolean);
  const port = vars.find((m) => m[1] === "HTTPD_PORT");
  return {
    hosts: vars.filter((m) => m[1].startsWith("HOST_")).map((m) => [m[1].slice(5).toLowerCase(), m[2]]),
    httpPort: port ? Number(port[2]) : null,
  };
}

// ips: { shortContainerId: "172.x.x.x" }; env from parseEnv.
export function buildModel(containers, ips, { hosts, httpPort }) {
  const tcp = (c) => (c.Publishers ?? []).filter((p) => p.Protocol === "tcp")
    .filter((p, i, all) => all.findIndex((q) => q.TargetPort === p.TargetPort) === i);
  // The container publishing port 80 on HTTPD_PORT (else the first one on 80) serves the HOST_* sites.
  const web = (c) => tcp(c).some((p) => p.TargetPort === 80 && p.PublishedPort && (!httpPort || p.PublishedPort === httpPort));
  const front = hosts.length ? containers.find(web) ?? null : null;
  const frontPort = front ? tcp(front).find((p) => p.TargetPort === 80).PublishedPort : null;
  const sites = front?.State === "running"
    ? hosts.map(([name, host]) => ({ name, url: `http://${host}${frontPort === 80 ? "" : `:${frontPort}`}` }))
    : [];
  const services = containers.map((c) => {
    const up = c.State === "running", ip = ips[c.ID];
    const links = [], addresses = [];
    for (const p of c === front ? [] : tcp(c)) {
      if (NOT_HTTP.has(p.TargetPort)) { if (p.PublishedPort) addresses.push(`127.0.0.1:${p.PublishedPort}`); continue; }
      if (!up) continue;
      // shortcut: unpublished ports go through the container IP, which only the host reaches on Linux (not Docker Desktop on macOS).
      if (p.PublishedPort) links.push(`http://localhost:${p.PublishedPort}`);
      else if (ip) links.push(`http://${ip}:${p.TargetPort}`);
    }
    return { name: c.Service, state: c.State, health: c.Health || null, status: c.Status, image: c.Image, tag: imageTag(c.Image), links, addresses };
  });
  return {
    project: containers[0]?.Project ?? null,
    running: services.filter((s) => s.state === "running").length,
    sites,
    services,
  };
}

// Compose's "container name already in use" errors → [["maildev", "57f82c63…"]], deduplicated.
export function nameConflicts(stderr) {
  const found = [...stderr.matchAll(/container name "\/([^"]+)" is already in use by container "([0-9a-f]+)"/g)];
  return [...new Map(found.map((m) => [m[1], m[2]])).entries()];
}
