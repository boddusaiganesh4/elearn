// Prometheus text metrics (plan 6.11). Counters and a latency histogram per route template; no names, emails, ids or text.
// The route template is the URL with its parameter values put back as {name}, so a class code never becomes a label.
const BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

type State = { start: number; requests: Map<string, number>; hist: Map<string, number[]> };
const g = globalThis as unknown as { __studioMetrics?: State };
const state: State = (g.__studioMetrics ??= { start: Date.now() / 1000, requests: new Map(), hist: new Map() });

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");

export function routeTemplate(pathname: string, params: Record<string, unknown>): string {
  let out = pathname;
  for (const [name, value] of Object.entries(params)) if (typeof value === "string" && value) out = out.split(`/${value}`).join(`/{${name}}`);
  return out;
}

export function observe(method: string, route: string, status: number, seconds: number) {
  const key = `${method}\u0000${route}\u0000${status}`;
  state.requests.set(key, (state.requests.get(key) ?? 0) + 1);
  const h = state.hist.get(route) ?? new Array(BUCKETS.length + 2).fill(0);
  BUCKETS.forEach((upper, i) => { if (seconds <= upper) h[i] += 1; });
  h[BUCKETS.length] += 1;
  h[BUCKETS.length + 1] += seconds;
  state.hist.set(route, h);
}

export function gauge(name: string, help: string, samples: { labels?: Record<string, string>; value: number }[]): string[] {
  const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} gauge`];
  for (const s of samples) {
    const tag = Object.entries(s.labels ?? {}).map(([k, v]) => `${k}="${esc(v)}"`).join(",");
    lines.push(tag ? `${name}{${tag}} ${s.value}` : `${name} ${s.value}`);
  }
  return lines;
}

export function render(extra: string[] = []): string {
  const S = 'service="studio"';
  const lines = [
    "# HELP alp_up 1 while the service is running.", "# TYPE alp_up gauge", `alp_up{${S}} 1`,
    "# HELP alp_process_start_time_seconds Unix time the service started.", "# TYPE alp_process_start_time_seconds gauge",
    `alp_process_start_time_seconds{${S}} ${Math.round(state.start)}`,
    "# HELP alp_http_requests_total Requests by method, route template and status.", "# TYPE alp_http_requests_total counter",
  ];
  for (const [key, n] of [...state.requests].sort()) {
    const [method, route, status] = key.split("\u0000");
    lines.push(`alp_http_requests_total{${S},method="${method}",route="${esc(route)}",status="${status}"} ${n}`);
  }
  lines.push("# HELP alp_http_request_duration_seconds Request time by route template.", "# TYPE alp_http_request_duration_seconds histogram");
  for (const [route, h] of [...state.hist].sort()) {
    const base = `${S},route="${esc(route)}"`;
    BUCKETS.forEach((upper, i) => lines.push(`alp_http_request_duration_seconds_bucket{${base},le="${upper}"} ${h[i]}`));
    lines.push(`alp_http_request_duration_seconds_bucket{${base},le="+Inf"} ${h[BUCKETS.length]}`);
    lines.push(`alp_http_request_duration_seconds_sum{${base}} ${h[BUCKETS.length + 1].toFixed(4)}`);
    lines.push(`alp_http_request_duration_seconds_count{${base}} ${h[BUCKETS.length]}`);
  }
  return [...lines, ...extra].join("\n") + "\n";
}
