import json as _json
import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.responses import Response as StarletteResponse

from app.core.config import settings

logger = logging.getLogger("sigmaspend")

MAX_PAYLOAD_BYTES = 8 * 1024

_SENSITIVE_FIELDS = {
    "description", "amount", "monthly_net_income", "account_number",
    "sort_code", "balance", "password", "token", "secret",
    "input",  # the rejected value, in a 422 reply
}


_MAX_SCRUB_DEPTH = 10


def _scrub(obj: object, depth: int = 0) -> object:
    """Hide sensitive fields at any level, inside lists too. Anything nested too deep to check is hidden."""
    if not isinstance(obj, (dict, list)):
        return obj
    if depth > _MAX_SCRUB_DEPTH:
        return "***"
    if isinstance(obj, list):
        return [_scrub(item, depth + 1) for item in obj]
    return {
        k: "***" if k.lower() in _SENSITIVE_FIELDS else _scrub(v, depth + 1)
        for k, v in obj.items()
    }


def _loggable(raw: bytes, content_type: str) -> object:
    """The body as it may be logged. Only JSON can be scrubbed field by field, so for anything else
    (uploaded files, forms, text, broken or oversized JSON) only its type and size are given."""
    mime = content_type.split(";")[0].strip().lower()
    omitted = {"_omitted": mime or "unknown type", "original_bytes": len(raw)}
    if mime != "application/json" or len(raw) > MAX_PAYLOAD_BYTES:
        return omitted
    try:
        return _scrub(_json.loads(raw))
    except (ValueError, RecursionError):
        return omitted


# Payslips, bank statements, tax figures and property plans: nothing sent to or returned by these is written to the log,
# not even in part.
_PRIVATE_PATHS = tuple(f"{settings.API_V1_STR}/{path}" for path in ("payslips", "upload", "tax", "property"))


MAX_REQUEST_BYTES = 50 * 1024 * 1024  # 50 MB overall request cap


def register_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def limit_request_size(request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length and int(content_length) > MAX_REQUEST_BYTES:
            return JSONResponse(
                status_code=413,
                content={"detail": f"Request body too large. Maximum allowed size is {MAX_REQUEST_BYTES // (1024 * 1024)} MB."},
            )
        return await call_next(request)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def log_requests_and_responses(request: Request, call_next):
        start_time = time.time()
        method = request.method
        path = request.url.path
        client_host = request.client.host if request.client else "unknown"

        # The app asks for these over and over: logging each one would bury everything else.
        if path.startswith((f"{settings.API_V1_STR}/logs", f"{settings.API_V1_STR}/upload/progress/")):
            return await call_next(request)

        private = path.startswith(_PRIVATE_PATHS)
        request_payload = None
        if method in ("POST", "PUT", "PATCH"):
            body_bytes = await request.body()
            if body_bytes and not private:
                request_payload = _loggable(body_bytes, request.headers.get("content-type", ""))

            async def _replay_receive():
                return {"type": "http.request", "body": body_bytes, "more_body": False}
            request = Request(request.scope, _replay_receive)

        elif method in ("GET", "DELETE"):
            params = dict(request.query_params)
            if params:
                request_payload = _scrub(params)

        http_extra = {"http_method": method, "http_path": path}

        logger.info(
            f"📥 Incoming: {method} {path} | Client IP: {client_host}",
            extra={"payload": request_payload, **http_extra},
        )

        try:
            response = await call_next(request)
            process_time = (time.time() - start_time) * 1000
            status_code = response.status_code

            response_body = b""
            async for chunk in response.body_iterator:
                response_body += chunk

            response_payload = None
            is_mutation = method in ("POST", "PUT", "PATCH", "DELETE")
            is_error = status_code >= 400
            content_type = response.headers.get("content-type", "")
            if not private and (is_mutation or is_error) and response_body:
                response_payload = _loggable(response_body, content_type)

            log_msg = f"📤 Response: {method} {path} -> Status: {status_code} | Latency: {process_time:.2f}ms"
            log_level = logger.warning if status_code >= 400 else logger.info
            log_level(log_msg, extra={"payload": response_payload, **http_extra})

            return StarletteResponse(
                content=response_body,
                status_code=status_code,
                headers=dict(response.headers),
                media_type=response.media_type,
            )

        except Exception as e:
            process_time = (time.time() - start_time) * 1000
            logger.error(
                f"💥 Pipeline Crash: {method} {path} failed after {process_time:.2f}ms | Error: {type(e).__name__ if private else e}",
                extra={"payload": request_payload, **http_extra},
            )
            raise e
