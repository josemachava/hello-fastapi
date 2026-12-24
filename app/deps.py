"""Who is making the request."""

from typing import Annotated

from fastapi import Cookie, Depends, HTTPException

from app.store import User, sessions, users

SESSION_COOKIE = "session"


def optional_user(session: Annotated[str | None, Cookie()] = None) -> User | None:
    found = sessions.get(session) if session else None
    return users.get(found.user_id) if found else None


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


OptionalUser = Annotated[User | None, Depends(optional_user)]
CurrentUser = Annotated[User, Depends(current_user)]
