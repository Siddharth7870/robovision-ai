
# from pathlib import Path
# from io import BytesIO
# import asyncio
# import json
# import os

# from contextlib import asynccontextmanager

# from dotenv import load_dotenv
# from pymongo import AsyncMongoClient

# from fastapi import (
#     FastAPI,
#     File,
#     Form,
#     HTTPException,
#     UploadFile,
# )
# from fastapi.middleware.cors import CORSMiddleware

# from google import genai
# from google.genai import types

# from PIL import Image, UnidentifiedImageError
# from ultralytics import YOLO


# # ==========================================
# # 1. LOAD ENVIRONMENT VARIABLES
# # ==========================================

# load_dotenv(Path(__file__).with_name(".env"))
# from auth import get_auth_router

# GEMINI_MODEL = os.getenv(
#     "GEMINI_MODEL",
#     "gemini-3.5-flash-lite"
# )

# GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

# MONGODB_URI = os.getenv("MONGODB_URI")
# MONGODB_DATABASE = os.getenv(
#     "MONGODB_DATABASE",
#     "robovision_db"
# )

# if not MONGODB_URI:
#     raise RuntimeError(
#         "MONGODB_URI is missing in backend/.env"
#     )


# # ==========================================
# # 2. MONGODB CONNECTION
# # ==========================================

# mongo_client = AsyncMongoClient(MONGODB_URI)

# db = mongo_client[MONGODB_DATABASE]


# # ==========================================
# # 3. FASTAPI LIFESPAN
# # ==========================================

# @asynccontextmanager
# async def lifespan(app: FastAPI):

#     print("RoboVision AI backend starting...")

#     try:
#         await mongo_client.admin.command("ping")
#         print("MongoDB connected successfully!")

#     except Exception as exc:
#         print("MongoDB connection failed:", repr(exc))

#     yield

#     await mongo_client.close()
#     print("MongoDB connection closed.")

from pathlib import Path
from io import BytesIO
import asyncio
import json
import os
from contextlib import asynccontextmanager

import certifi
from dotenv import load_dotenv
from pymongo import AsyncMongoClient

from fastapi import (
    FastAPI,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware

from google import genai
from google.genai import types

from PIL import Image, UnidentifiedImageError
from ultralytics import YOLO


# ==========================================
# 1. LOAD ENVIRONMENT VARIABLES
# ==========================================

load_dotenv(Path(__file__).with_name(".env"), override=True)
from auth import get_auth_router

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

# Strip accidental quotes or whitespace from .env
RAW_URI = os.getenv("MONGODB_URI", "")
MONGODB_URI = RAW_URI.strip().strip('"').strip("'")

MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "robovision_db").strip()

if not MONGODB_URI:
    raise RuntimeError("MONGODB_URI is missing in backend/.env")


# ==========================================
# 2. MONGODB CONNECTION (WITH CERTIFI)
# ==========================================

mongo_client = AsyncMongoClient(
    MONGODB_URI,
    tlsCAFile=certifi.where(),
    serverSelectionTimeoutMS=10000,
)

db = mongo_client[MONGODB_DATABASE]


# ==========================================
# 3. FASTAPI LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("RoboVision AI backend starting...")

    try:
        await mongo_client.admin.command("ping")
        print("MongoDB connected successfully!")
    except Exception as exc:
        print("MongoDB connection failed:", repr(exc))

    yield

    await mongo_client.close()
    print("MongoDB connection closed.")
# ==========================================
# 4. FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="RoboVision AI API",
    lifespan=lifespan
)
app.include_router(get_auth_router(db))


# ==========================================
# 5. CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# 6. YOLO MODEL
# ==========================================

model = YOLO("yolo11n.pt")


# ==========================================
# 7. HOME ROUTE
# ==========================================

@app.get("/")
def home():

    return {
        "message": "RoboVision AI backend is running",
        "status": "ready",
    }


# ==========================================
# 8. HEALTH CHECK
# ==========================================

@app.get("/health")
def health():

    return {
        "status": "ok"
    }


# ==========================================
# 9. MONGODB TEST
# ==========================================

@app.get("/mongodb-test")
async def mongodb_test():

    try:
        await mongo_client.admin.command("ping")

        return {
            "status": "success",
            "message": "MongoDB connected successfully!",
            "database": MONGODB_DATABASE
        }

    except Exception as exc:

        print("MongoDB connection failed:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail=(
                "MongoDB connection failed. "
                "Check backend terminal."
            )
        )


# ==========================================
# 10. YOLO OBJECT DETECTION
# ==========================================

@app.post("/detect")
async def detect_objects(file: UploadFile = File(...)):

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a valid image file.",
        )

    contents = await file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The image is empty.",
        )

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Image size must be 10 MB or less.",
        )

    try:
        image = Image.open(
            BytesIO(contents)
        ).convert("RGB")

    except (UnidentifiedImageError, OSError):

        raise HTTPException(
            status_code=400,
            detail="The uploaded file could not be read as an image.",
        )

    try:

        results = await asyncio.to_thread(
            model.predict,
            image,
            conf=0.25,
            verbose=False,
        )

        result = results[0]

        detections = []

        for box in result.boxes:

            class_id = int(box.cls[0].item())

            detections.append({

                "label": model.names[class_id],

                "confidence": round(
                    float(box.conf[0].item()),
                    4
                ),

                "box": [
                    round(float(value), 2)
                    for value in box.xyxy[0].tolist()
                ],

            })

        return {

            "filename": file.filename,

            "image_width": image.width,

            "image_height": image.height,

            "count": len(detections),

            "detections": detections,

        }

    except Exception as exc:

        print("YOLO detection failed:", str(exc))

        raise HTTPException(
            status_code=500,
            detail="Object detection failed. Check the backend terminal.",
        )


# ==========================================
# 11. GEMINI VISION CHAT
# ==========================================

@app.post("/vision-chat")
async def vision_chat(

    image: UploadFile = File(...),

    question: str = Form(...),

    history: str = Form("[]"),

):

    if not GEMINI_API_KEY:

        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is missing. Check backend/.env.",
        )

    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    if image.content_type not in allowed_types:

        raise HTTPException(
            status_code=400,
            detail="Please upload a JPG, PNG, or WEBP image.",
        )

    clean_question = question.strip()

    if not clean_question:

        raise HTTPException(
            status_code=400,
            detail="Please enter a question about the image.",
        )

    if len(clean_question) > 2000:

        raise HTTPException(
            status_code=400,
            detail="Please keep your question under 2000 characters.",
        )

    image_bytes = await image.read()

    if not image_bytes:

        raise HTTPException(
            status_code=400,
            detail="The uploaded image is empty.",
        )

    if len(image_bytes) > 10 * 1024 * 1024:

        raise HTTPException(
            status_code=413,
            detail="Image size must be 10 MB or less.",
        )

    # Validate uploaded image
    try:

        with Image.open(BytesIO(image_bytes)) as uploaded_image:
            uploaded_image.verify()

    except (UnidentifiedImageError, OSError):

        raise HTTPException(
            status_code=400,
            detail="The uploaded file could not be read as an image.",
        )

    # Read recent conversation history
    try:

        previous_messages = json.loads(history)

        if not isinstance(previous_messages, list):
            previous_messages = []

    except (json.JSONDecodeError, TypeError):

        previous_messages = []

    context_lines = []

    for item in previous_messages[-4:]:

        if not isinstance(item, dict):
            continue

        role = item.get("role")

        message_text = item.get("text")

        if (
            role in ("user", "assistant")
            and isinstance(message_text, str)
        ):

            context_lines.append(
                f"{role}: {message_text[:500]}"
            )

    conversation_context = "\n".join(context_lines)

    # Gemini prompt
    prompt = f"""
You are RoboVision AI, a friendly visual assistant.

Your goal is to help the user understand the image quickly.

RULES:

1. Answer in the same language as the user's current question.
2. Use simple, natural Hindi or English.
3. Give a short answer first, normally 2 to 4 sentences.
4. For a simple identification question, answer in one sentence.
5. Explain technical terms in everyday language when necessary.
6. Do not write a long report unless the user asks for detail.
7. Do not use Markdown symbols, asterisks, headings, or tables.
8. Write naturally so the answer can also be read aloud.
9. Never invent information. If a detail is unclear, say so.
10. For sensitive documents, do not repeat private identifiers.
11. Only identify brands when visible evidence supports it.
12. Use previous messages for relevant follow-up questions.

Recent conversation:

{conversation_context or "No previous messages."}

User's current question:

{clean_question}
"""

    try:

        client = genai.Client(
            api_key=GEMINI_API_KEY
        )

        response = await asyncio.to_thread(

            client.models.generate_content,

            model=GEMINI_MODEL,

            contents=[

                types.Part.from_bytes(
                    data=image_bytes,
                    mime_type=image.content_type,
                ),

                prompt,

            ],

            config=types.GenerateContentConfig(

                temperature=0.3,

                max_output_tokens=300,

            ),

        )

        answer = (response.text or "").strip()

        if not answer:

            answer = (
                "I could not generate an answer. "
                "Please try asking in a different way."
            )

        return {

            "answer": answer,

            "speech_text": answer,

            "model": GEMINI_MODEL,

            "filename": image.filename,

        }

    except Exception as exc:

        print(
            "Gemini vision request failed:",
            repr(exc)
        )

        raise HTTPException(
            status_code=502,
            detail=(
                "Gemini request failed. Check the backend terminal, "
                "model access, internet connection, API key, and API limits."
            ),
        )
