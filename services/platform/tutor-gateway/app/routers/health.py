from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from .. import metrics

router = APIRouter()


@router.get("/v1/health")
def get_health(request: Request) -> dict[str, str]:
    return {"status": "ok", "provider": request.app.state.settings.llm_provider}


@router.get("/v1/metrics", response_class=PlainTextResponse)
def get_metrics() -> PlainTextResponse:
    """Prometheus text. Counts only: no question text, no learner or class ids."""
    return PlainTextResponse(metrics.render(), media_type=metrics.CONTENT_TYPE)
