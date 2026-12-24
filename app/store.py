"""Users and sessions, kept in memory.

Everything here is lost when the app restarts, and isn't shared between
processes. To use a database, replace the bodies of these methods and keep
their names: the rest of the app only talks to `users`, `sessions` and
`accounts`.
"""

import hashlib
import secrets
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta, timezone
from threading import Lock
from uuid import uuid4

SESSION_LIFETIME = timedelta(days=7)
MAX_USERS = 1000
MAX_SESSIONS = 5000
MAX_ACCOUNTS = 200  # email accounts for each user


class EmailTaken(Exception):
    pass


class StoreFull(Exception):
    pass


def now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class User:
    name: str
    email: str
    password_hash: str = field(repr=False)
    id: str = field(default_factory=lambda: uuid4().hex)
    created_at: datetime = field(default_factory=now)


@dataclass(frozen=True)
class Session:
    user_id: str
    expires_at: datetime


@dataclass(frozen=True)
class Account:
    """An email account that a user manages."""

    email: str
    password_hash: str = field(repr=False)
    id: str = field(default_factory=lambda: uuid4().hex)
    created_at: datetime = field(default_factory=now)
    password_changed_at: datetime = field(default_factory=now)


class UserStore:
    def __init__(self) -> None:
        self._by_id: dict[str, User] = {}
        self._by_email: dict[str, User] = {}
        self._lock = Lock()

    def add(self, name: str, email: str, password_hash: str) -> User:
        with self._lock:
            if email in self._by_email:
                raise EmailTaken
            if len(self._by_id) >= MAX_USERS:
                raise StoreFull
            user = User(name=name, email=email, password_hash=password_hash)
            self._by_id[user.id] = self._by_email[email] = user
            return user

    def get(self, user_id: str) -> User | None:
        return self._by_id.get(user_id)

    def get_by_email(self, email: str) -> User | None:
        return self._by_email.get(email)


class SessionStore:
    """Only a hash of each token is kept, never the token itself."""

    def __init__(self) -> None:
        self._sessions: dict[str, Session] = {}
        self._lock = Lock()

    @staticmethod
    def _key(token: str) -> str:
        return hashlib.sha256(token.encode()).hexdigest()

    def create(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        with self._lock:
            while len(self._sessions) >= MAX_SESSIONS:
                del self._sessions[next(iter(self._sessions))]  # the oldest
            self._sessions[self._key(token)] = Session(user_id, now() + SESSION_LIFETIME)
        return token

    def get(self, token: str) -> Session | None:
        session = self._sessions.get(self._key(token))
        if session and session.expires_at <= now():
            self.delete(token)
            return None
        return session

    def delete(self, token: str) -> None:
        with self._lock:
            self._sessions.pop(self._key(token), None)


class AccountStore:
    """Email accounts, by owner. Users only ever reach their own."""

    def __init__(self) -> None:
        self._by_owner: dict[str, dict[str, Account]] = {}
        self._lock = Lock()

    def list(self, owner_id: str) -> list[Account]:
        with self._lock:
            found = self._by_owner.get(owner_id, {}).values()
            return sorted(found, key=lambda a: a.created_at, reverse=True)

    def add(self, owner_id: str, email: str, password_hash: str) -> Account:
        with self._lock:
            owned = self._by_owner.setdefault(owner_id, {})
            if any(a.email == email for a in owned.values()):
                raise EmailTaken
            if len(owned) >= MAX_ACCOUNTS:
                raise StoreFull
            account = Account(email=email, password_hash=password_hash)
            owned[account.id] = account
            return account

    def set_password(self, owner_id: str, account_id: str, password_hash: str) -> Account | None:
        with self._lock:
            owned = self._by_owner.get(owner_id, {})
            if account_id not in owned:
                return None
            owned[account_id] = replace(
                owned[account_id], password_hash=password_hash, password_changed_at=now()
            )
            return owned[account_id]

    def delete(self, owner_id: str, account_id: str) -> bool:
        with self._lock:
            return self._by_owner.get(owner_id, {}).pop(account_id, None) is not None


users = UserStore()
sessions = SessionStore()
accounts = AccountStore()
