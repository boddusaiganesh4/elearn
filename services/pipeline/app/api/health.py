from fastapi import APIRouter, Request

from app.config import PIPELINE_VERSION

router = APIRouter()


@router.get("/v1/health")
def health(request: Request) -> dict:
    return {"status": "ok", "provider": request.app.state.settings.provider, "version": PIPELINE_VERSION}


@router.get("/v1/quota")
def quota(request: Request) -> dict:
    settings, provider = request.app.state.settings, request.app.state.provider
    usage = provider.usage()
    out = {"provider": settings.provider, "requestsToday": usage["requestsToday"], "paused": usage["paused"],
           "estimatedDailyLimit": settings.daily_request_budget}
    if usage.get("resumesAt"):
        out["resumesAt"] = usage["resumesAt"]
    return out
