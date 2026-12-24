"""Accounts API: sign up, sign in, sign out and the current user."""

from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response

from app.deps import SESSION_COOKIE, CurrentUser
from app.schemas import SignIn, SignUp, UserOut
from app.security import hash_password, verify_password
from app.store import SESSION_LIFETIME, EmailTaken, StoreFull, User, sessions, users

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Checked when the email is unknown, so both cases take the same time.
_NO_USER_HASH = hash_password("no such user")


def _is_https(request: Request) -> bool:
    return "https" in (request.url.scheme, request.headers.get("x-forwarded-proto"))


def _start_session(user: User, request: Request, response: Response) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        sessions.create(user.id),
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=_is_https(request),
    )


@router.post("/signup", status_code=201)
def sign_up(data: SignUp, request: Request, response: Response) -> UserOut:
    if users.get_by_email(data.email):
        raise HTTPException(409, "An account with this email already exists.")
    try:
        user = users.add(data.name, data.email, hash_password(data.password))
    except EmailTaken:
        raise HTTPException(409, "An account with this email already exists.") from None
    except StoreFull:
        raise HTTPException(503, "New accounts are paused right now.") from None
    _start_session(user, request, response)
    return UserOut.model_validate(user, from_attributes=True)


@router.post("/signin")
def sign_in(data: SignIn, request: Request, response: Response) -> UserOut:
    user = users.get_by_email(data.email)
    valid = verify_password(data.password, user.password_hash if user else _NO_USER_HASH)
    if not user or not valid:
        raise HTTPException(401, "Email or password is incorrect.")
    _start_session(user, request, response)
    return UserOut.model_validate(user, from_attributes=True)


@router.post("/signout", status_code=204)
def sign_out(response: Response, session: Annotated[str | None, Cookie()] = None) -> None:
    if session:
        sessions.delete(session)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user, from_attributes=True)
