import hashlib
import hmac
import time
from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import firebase_admin
from firebase_admin import auth as firebase_auth
from .config import get_settings


bearer_scheme = HTTPBearer(auto_error=False)
_firebase_initialized = False


@dataclass(frozen=True)
class AdminPrincipal:
    uid: str
    email: str
    auth_mode: str


def _ensure_firebase_app() -> None:
    global _firebase_initialized
    if _firebase_initialized:
        return
    settings = get_settings()
    if not firebase_admin._apps:
        firebase_admin.initialize_app(options={"projectId": settings.firebase_project_id})
    _firebase_initialized = True


def issue_demo_token(passcode: str) -> str:
    settings = get_settings()
    if settings.require_firebase_auth:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo passcode login is disabled when REQUIRE_FIREBASE_AUTH=true.",
        )
    if not hmac.compare_digest(passcode, settings.demo_admin_passcode):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid café manager passcode.",
        )
    exp = int(time.time()) + 86400
    payload = f"demo-manager@popup-991a91:{exp}"
    sig = hmac.new(
        settings.demo_admin_passcode.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"demo.{exp}.{sig}"


def _verify_demo_token(token: str) -> AdminPrincipal | None:
    settings = get_settings()
    if settings.require_firebase_auth or not token.startswith("demo."):
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    _, exp_str, sig = parts
    try:
        exp = int(exp_str)
    except ValueError:
        return None
    if exp < int(time.time()):
        return None
    payload = f"demo-manager@popup-991a91:{exp}"
    expected_sig = hmac.new(
        settings.demo_admin_passcode.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None
    return AdminPrincipal(
        uid="demo_manager",
        email="manager@brewandcrumb.in",
        auth_mode="demo",
    )


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AdminPrincipal:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for café admin actions.",
        )

    token = credentials.credentials.strip()
    demo_principal = _verify_demo_token(token)
    if demo_principal is not None:
        return demo_principal

    try:
        _ensure_firebase_app()
        decoded = firebase_auth.verify_id_token(token)
        return AdminPrincipal(
            uid=decoded["uid"],
            email=decoded.get("email", "firebase-user@popup-991a91"),
            auth_mode="firebase",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Firebase ID token.",
        ) from exc
