
import os
import asyncio
import jwt
import secrets
import hashlib
import smtplib

from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from pwdlib import PasswordHash
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr


router = APIRouter(prefix="/auth", tags=["Authentication"])

password_hash = PasswordHash.recommended()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

SMTP_EMAIL = os.getenv("SMTP_EMAIL")
SMTP_APP_PASSWORD = os.getenv("SMTP_APP_PASSWORD")
FRONTEND_URL = os.getenv(
    "FRONTEND_URL",
    "http://localhost:5173"
)


# ==========================================
# REQUEST MODELS
# ==========================================

class SignupRequest(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


# ==========================================
# JWT TOKEN
# ==========================================

def create_access_token(user_id: str):
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": user_id,
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )


# ==========================================
# PASSWORD RESET EMAIL
# ==========================================

def send_reset_email(email: str, reset_link: str):

    if not SMTP_EMAIL or not SMTP_APP_PASSWORD:
        raise RuntimeError("Gmail SMTP settings are missing.")

    message = EmailMessage()

    message["Subject"] = "RoboVision AI - Password Reset"
    message["From"] = SMTP_EMAIL
    message["To"] = email

    message.set_content(
        f"""
Hello,

We received a request to reset your RoboVision AI password.

Click the link below to create a new password:

{reset_link}

This link expires in 30 minutes.

If you did not request this password reset,
you can safely ignore this email.

Regards,
RoboVision AI Team
"""
    )

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
        server.login(SMTP_EMAIL, SMTP_APP_PASSWORD)
        server.send_message(message)


# ==========================================
# AUTH ROUTER
# ==========================================

def get_auth_router(db):

    @router.post("/signup")
    async def signup(data: SignupRequest):

        if len(data.password) < 8:
            raise HTTPException(
                status_code=400,
                detail="Password must be at least 8 characters"
            )

        existing_user = await db.users.find_one(
            {"email": data.email.lower()}
        )

        if existing_user:
            raise HTTPException(
                status_code=409,
                detail="Email already registered"
            )

        user = {
            "name": data.name,
            "email": data.email.lower(),
            "password": password_hash.hash(data.password),
            "created_at": datetime.now(timezone.utc)
        }

        result = await db.users.insert_one(user)

        return {
            "message": "Signup successful",
            "user_id": str(result.inserted_id)
        }

    @router.post("/login")
    async def login(data: LoginRequest):

        user = await db.users.find_one(
            {"email": data.email.lower()}
        )

        if not user or not password_hash.verify(
            data.password, user["password"]
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password"
            )

        token = create_access_token(str(user["_id"]))

        return {
            "message": "Login successful",
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": str(user["_id"]),
                "name": user["name"],
                "email": user["email"]
            }
        }

    # ======================================
    # FORGOT PASSWORD
    # ======================================

    @router.post("/forgot-password")
    async def forgot_password(data: ForgotPasswordRequest):

        email = data.email.lower()

        user = await db.users.find_one(
            {"email": email}
        )

        # Same response whether account exists or not.
        response = {
            "message": (
                "If an account exists for this email, "
                "a password reset link has been sent."
            )
        }

        if not user:
            return response

        # Generate secure random reset token.
        reset_token = secrets.token_urlsafe(32)

        # Store only the SHA-256 hash in MongoDB.
        token_hash = hashlib.sha256(
            reset_token.encode()
        ).hexdigest()

        expiry = datetime.now(timezone.utc) + timedelta(
            minutes=30
        )

        await db.users.update_one(
            {"_id": user["_id"]},
            {
                "$set": {
                    "reset_token_hash": token_hash,
                    "reset_token_expires_at": expiry
                }
            }
        )

        reset_link = (
            f"{FRONTEND_URL.rstrip('/')}"
            f"/?reset_token={reset_token}"
        )

        try:
            await asyncio.to_thread(
                send_reset_email,
                email,
                reset_link
            )

        except Exception:
            await db.users.update_one(
                {"_id": user["_id"]},
                {
                    "$unset": {
                        "reset_token_hash": "",
                        "reset_token_expires_at": ""
                    }
                }
            )

            raise HTTPException(
                status_code=500,
                detail="Unable to send reset email. Check SMTP settings."
            )

        return response

    # ======================================
    # RESET PASSWORD
    # ======================================

    @router.post("/reset-password")
    async def reset_password(data: ResetPasswordRequest):

        if len(data.new_password) < 8:
            raise HTTPException(
                status_code=400,
                detail="Password must be at least 8 characters"
            )

        token_hash = hashlib.sha256(
            data.token.encode()
        ).hexdigest()

        now = datetime.now(timezone.utc)

        user = await db.users.find_one(
            {
                "reset_token_hash": token_hash,
                "reset_token_expires_at": {"$gt": now}
            }
        )

        if not user:
            raise HTTPException(
                status_code=400,
                detail="Invalid or expired reset link."
            )

        await db.users.update_one(
            {
                "_id": user["_id"],
                "reset_token_hash": token_hash
            },
            {
                "$set": {
                    "password": password_hash.hash(
                        data.new_password
                    )
                },
                "$unset": {
                    "reset_token_hash": "",
                    "reset_token_expires_at": ""
                }
            }
        )

        return {
            "message": (
                "Password reset successful. "
                "Please log in with your new password."
            )
        }

    return router
