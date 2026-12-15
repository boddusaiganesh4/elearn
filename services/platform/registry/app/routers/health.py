from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from .. import metrics

router = APIRouter()


@router.get("/v1/health")
def get_health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/v1/metrics", response_class=PlainTextResponse)
def get_metrics(request: Request) -> PlainTextResponse:
    """Prometheus text. Counts only. Behind the reverse proxy this path is not published."""
    storage = request.app.state.storage
    extra = metrics.gauge("alp_registry_classes", "Classes with an index.", [({}, len(storage.all_class_codes()))])
    extra += metrics.gauge("alp_registry_packs", "Published pack versions.", [({}, sum(1 for _ in storage.all_packs()))])
    return PlainTextResponse(metrics.render(extra), media_type=metrics.CONTENT_TYPE)
