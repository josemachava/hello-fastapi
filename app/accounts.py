"""Email accounts API: list, create, change password and delete.

This keeps the list of accounts only. To make them real mailboxes, call the
mail server from these routes, where the plain password is still available.
"""

from fastapi import APIRouter, HTTPException

from app.deps import CurrentUser
from app.schemas import AccountOut, NewAccount, NewPassword
from app.security import hash_password
from app.store import EmailTaken, StoreFull, accounts

router = APIRouter(prefix="/api/accounts", tags=["email accounts"])

GONE = "That account no longer exists."


@router.get("")
def list_accounts(user: CurrentUser) -> list[AccountOut]:
    return [AccountOut.model_validate(a, from_attributes=True) for a in accounts.list(user.id)]


@router.post("", status_code=201)
def create_account(data: NewAccount, user: CurrentUser) -> AccountOut:
    try:
        account = accounts.add(user.id, data.email, hash_password(data.password))
    except EmailTaken:
        raise HTTPException(409, f"{data.email} already exists.") from None
    except StoreFull:
        raise HTTPException(409, "You've reached the limit of accounts. Delete one first.") from None
    return AccountOut.model_validate(account, from_attributes=True)


@router.put("/{account_id}/password")
def change_password(account_id: str, data: NewPassword, user: CurrentUser) -> AccountOut:
    account = accounts.set_password(user.id, account_id, hash_password(data.password))
    if not account:
        raise HTTPException(404, GONE)
    return AccountOut.model_validate(account, from_attributes=True)


@router.delete("/{account_id}", status_code=204)
def delete_account(account_id: str, user: CurrentUser) -> None:
    if not accounts.delete(user.id, account_id):
        raise HTTPException(404, GONE)
