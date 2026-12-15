from __future__ import annotations

from fastapi.testclient import TestClient


def test_metrics_are_prometheus_text(harness) -> None:
    client: TestClient = harness.client
    client.get("/v1/health")
    res = client.get("/v1/metrics")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/plain")
    assert 'alp_up{service="tutor-gateway"} 1' in res.text
    assert 'route="/v1/health"' in res.text
