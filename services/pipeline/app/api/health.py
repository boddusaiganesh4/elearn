from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from app import metrics

from app.config import PIPELINE_VERSION

router = APIRouter()


@router.get("/v1/health")
def health(request: Request) -> dict:
    return {"status": "ok", "provider": request.app.state.settings.provider, "version": PIPELINE_VERSION}


@router.get("/v1/metrics", response_class=PlainTextResponse)
def metrics_text(request: Request) -> PlainTextResponse:
    """Prometheus text. Counts only: nothing here names a person, a file or a learner."""
    usage = request.app.state.provider.usage()
    extra = metrics.gauge("alp_pipeline_jobs", "Jobs by status.", [({"status": k}, v) for k, v in sorted(request.app.state.store.counts_by_status().items())])
    extra += metrics.gauge("alp_pipeline_ai_requests_today", "AI requests made today.", [({}, usage["requestsToday"])])
    extra += metrics.gauge("alp_pipeline_ai_paused", "1 while the AI quota is exhausted and jobs wait.", [({}, 1 if usage["paused"] else 0)])
    return PlainTextResponse(metrics.render(extra), media_type=metrics.CONTENT_TYPE)


@router.get("/v1/quota")
def quota(request: Request) -> dict:
    settings, provider = request.app.state.settings, request.app.state.provider
    usage = provider.usage()
    out = {"provider": settings.provider, "requestsToday": usage["requestsToday"], "paused": usage["paused"],
           "estimatedDailyLimit": settings.daily_request_budget}
    if usage.get("resumesAt"):
        out["resumesAt"] = usage["resumesAt"]
    return out
