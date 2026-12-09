from pathlib import Path

import uvicorn

from .config import Settings, load_dotenv

if __name__ == "__main__":
    load_dotenv(Path(".env"))
    uvicorn.run("app.main:create_app", factory=True, host="0.0.0.0", port=Settings.from_env().port,  # noqa: S104
                log_config=None, access_log=False)
