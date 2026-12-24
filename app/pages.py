"""The HTML pages."""

from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates

from app.deps import OptionalUser

BASE = Path(__file__).parent

router = APIRouter(include_in_schema=False, default_response_class=HTMLResponse)
templates = Jinja2Templates(directory=BASE / "templates")


def _page(request: Request, name: str, **context):
    # Pages depend on who is signed in, so browsers must not reuse them.
    return templates.TemplateResponse(
        request, name, context, headers={"Cache-Control": "no-store"}
    )


@router.get("/")
def sign_in(request: Request, user: OptionalUser):
    if user:
        return RedirectResponse("/dashboard", 303)
    return _page(request, "signin.html")


@router.get("/signup")
def sign_up(request: Request, user: OptionalUser):
    if user:
        return RedirectResponse("/dashboard", 303)
    return _page(request, "signup.html")


@router.get("/dashboard")
def dashboard(request: Request, user: OptionalUser):
    if not user:
        return RedirectResponse("/", 303)
    return _page(request, "dashboard.html", user=user)
