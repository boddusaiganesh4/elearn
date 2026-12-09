"""Time helpers. Everything on the wire is RFC 3339 UTC with a Z suffix."""
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

PACIFIC = ZoneInfo("America/Los_Angeles")


def utcnow() -> datetime:
    return datetime.now(UTC)


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def now_iso() -> str:
    return iso(utcnow())


def parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def pacific_day(now: datetime | None = None) -> str:
    return (now or utcnow()).astimezone(PACIFIC).strftime("%Y-%m-%d")


def next_pacific_midnight(now: datetime | None = None) -> datetime:
    local = (now or utcnow()).astimezone(PACIFIC)
    nxt = (local + timedelta(days=1)).replace(hour=0, minute=0, second=5, microsecond=0)
    return nxt.astimezone(UTC)
