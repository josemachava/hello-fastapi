"""Password hashing with scrypt, from the standard library."""

import hashlib
import hmac
import os
from threading import BoundedSemaphore

# Each hash uses 16 MB, so limit how many run at once on a small server.
_slots = BoundedSemaphore(2)


def _scrypt(password: str, salt: bytes) -> bytes:
    with _slots:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))
