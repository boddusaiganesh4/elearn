"""Prometheus text metrics (plan 6.11). Counters and a latency histogram per route template; no PII, no learner ids, no
paths with ids in them (the route template such as /v1/health or /v1/jobs/{job_id} is the label, never the real URL)."""
from __future__ import annotations

import threading
import time
from collections import defaultdict

SERVICE = "tutor-gateway"
BUCKETS = (0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0)
CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8"
_START = time.time()
_lock = threading.Lock()
_requests: dict[tuple[str, str, int], int] = defaultdict(int)
_hist: dict[str, list[float]] = {}  # route -> [bucket counts..., +Inf count, sum]


def _esc(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")


def route_of(scope: dict) -> str:
    route = scope.get("route")
    return getattr(route, "path", None) or "unmatched"


def observe(method: str, route: str, status: int, seconds: float) -> None:
    with _lock:
        _requests[(method, route, status)] += 1
        h = _hist.setdefault(route, [0.0] * (len(BUCKETS) + 2))
        for i, upper in enumerate(BUCKETS):
            if seconds <= upper:
                h[i] += 1
        h[len(BUCKETS)] += 1
        h[len(BUCKETS) + 1] += seconds


def gauge(name: str, help_text: str, samples: list[tuple[dict[str, str], float]]) -> list[str]:
    lines = [f"# HELP {name} {help_text}", f"# TYPE {name} gauge"]
    for labels, value in samples:
        tag = ",".join(f'{k}="{_esc(v)}"' for k, v in labels.items())
        lines.append(f"{name}{{{tag}}} {value:g}" if tag else f"{name} {value:g}")
    return lines


def render(extra: list[str] | None = None) -> str:
    lines = [
        "# HELP alp_up 1 while the service is running.", "# TYPE alp_up gauge", f'alp_up{{service="{SERVICE}"}} 1',
        "# HELP alp_process_start_time_seconds Unix time the service started.", "# TYPE alp_process_start_time_seconds gauge",
        f'alp_process_start_time_seconds{{service="{SERVICE}"}} {_START:.0f}',
        "# HELP alp_http_requests_total Requests by method, route template and status.", "# TYPE alp_http_requests_total counter",
    ]
    with _lock:
        for (method, route, status), n in sorted(_requests.items()):
            labels = f'service="{SERVICE}",method="{method}",route="{_esc(route)}",status="{status}"'
            lines.append(f"alp_http_requests_total{{{labels}}} {n}")
        lines += [
            "# HELP alp_http_request_duration_seconds Request time by route template.",
            "# TYPE alp_http_request_duration_seconds histogram",
        ]
        for route, h in sorted(_hist.items()):
            base = f'service="{SERVICE}",route="{_esc(route)}"'
            for i, upper in enumerate(BUCKETS):
                lines.append(f'alp_http_request_duration_seconds_bucket{{{base},le="{upper:g}"}} {h[i]:g}')
            lines.append(f'alp_http_request_duration_seconds_bucket{{{base},le="+Inf"}} {h[len(BUCKETS)]:g}')
            lines.append(f'alp_http_request_duration_seconds_sum{{{base}}} {h[len(BUCKETS) + 1]:.4f}')
            lines.append(f'alp_http_request_duration_seconds_count{{{base}}} {h[len(BUCKETS)]:g}')
    lines += extra or []
    return "\n".join(lines) + "\n"
