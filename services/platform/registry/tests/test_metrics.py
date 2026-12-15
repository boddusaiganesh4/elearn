from __future__ import annotations

from conftest import CODE
from fastapi.testclient import TestClient


def test_metrics_are_prometheus_text_without_ids(loaded: TestClient) -> None:
    loaded.get(f"/v1/classes/{CODE}")
    loaded.get("/v1/health")
    res = loaded.get("/v1/metrics")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/plain")
    body = res.text
    assert 'alp_up{service="registry"} 1' in body
    assert 'route="/v1/health"' in body
    assert "alp_registry_classes" in body and "alp_registry_packs" in body
    # the route template is the label, never the real class code
    assert CODE not in body
    assert "alp_http_request_duration_seconds_bucket" in body
