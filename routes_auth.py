from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.database import get_database
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.user import TokenResponse, UserLoginRequest, UserPublic, UserRegisterRequest
from app.services.audit import log_activity

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(payload: UserRegisterRequest) -> TokenResponse:
    db = get_database()
    email_norm = payload.email.strip().lower()
    existing = await db.users.find_one({"email": email_norm})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc)
    user_doc = {
        "user_id": user_id,
        "full_name": payload.full_name.strip(),
        "email": email_norm,
        "password_hash": hash_password(payload.password),
        "role": "analyst",
        "created_at": now,
    }
    await db.users.insert_one(user_doc)
    await log_activity(
        owner_id=user_id,
        action="USER_REGISTER",
        summary=f"Registered analyst account '{email_norm}'",
    )

    token = create_access_token(user_id, {"email": email_norm, "role": "analyst"})
    return TokenResponse(
        access_token=token,
        user=UserPublic(
            user_id=user_id,
            full_name=user_doc["full_name"],
            email=email_norm,
            role="analyst",
            created_at=now,
        ),
    )


@router.post("/login", response_model=TokenResponse)
async def login_user(payload: UserLoginRequest) -> TokenResponse:
    db = get_database()
    email_norm = payload.email.strip().lower()
    user_doc = await db.users.find_one({"email": email_norm})
    if not user_doc or not verify_password(payload.password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    await log_activity(
        owner_id=user_doc["user_id"],
        action="USER_LOGIN",
        summary=f"Analyst '{email_norm}' signed in",
    )

    token = create_access_token(
        user_doc["user_id"], {"email": email_norm, "role": user_doc.get("role", "analyst")}
    )
    return TokenResponse(
        access_token=token,
        user=UserPublic(
            user_id=user_doc["user_id"],
            full_name=user_doc["full_name"],
            email=user_doc["email"],
            role=user_doc.get("role", "analyst"),
            created_at=user_doc["created_at"],
        ),
    )


@router.post("/logout")
async def logout_user(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, str]:
    await log_activity(
        owner_id=current_user["user_id"],
        action="USER_LOGOUT",
        summary=f"Analyst '{current_user['email']}' logged out",
    )
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserPublic)
async def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> UserPublic:
    return UserPublic(**current_user)
