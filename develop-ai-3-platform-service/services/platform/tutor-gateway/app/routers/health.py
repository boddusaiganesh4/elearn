from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/v1/health")
def get_health(request: Request) -> dict[str, str]:
    return {"status": "ok", "provider": request.app.state.settings.llm_provider}
