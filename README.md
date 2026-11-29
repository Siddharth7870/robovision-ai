# RoboVision AI

**RoboVision AI** is a full-stack, AI-powered robotic vision web application that combines **YOLOv11 object detection**, **Google Gemini multimodal vision chat**, **live camera frame analysis**, **bilingual hands-free voice conversation (Hindi & English)**, and **JWT + MongoDB user authentication**.

It is structured as a decoupled **React + Vite** frontend (`ai-robotic-vision/`) communicating over REST APIs with a **FastAPI** Python backend (`backend/`).

---

## Table of Contents

- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Folder Structure](#folder-structure)
- [Architecture & Data Flow](#architecture--data-flow)
- [Backend API Reference](#backend-api-reference)
- [MongoDB Data Model](#mongodb-data-model)
- [Environment Variables](#environment-variables)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Running the Application](#running-the-application)
- [Frontend Scripts & Linting](#frontend-scripts--linting)
- [Browser Requirements & Known Notes](#browser-requirements--known-notes)

---

## Key Features

### 1. Authentication & Account Management
- **Signup & Login:** Email/password registration and login backed by MongoDB (`users` collection).
- **Password Security:** Passwords must be at least 8 characters and are hashed using `pwdlib` (`PasswordHash.recommended()`, Argon2 via `argon2-cffi`).
- **JWT Sessions:** Issues `HS256` JSON Web Tokens expiring in **60 minutes** (`PyJWT`), persisted in browser `localStorage` under `rv_auth`.
- **Forgot & Reset Password Flow:**
  - Generates a cryptographically secure token (`secrets.token_urlsafe(32)`).
  - Stores only its **SHA-256 hash** and a **30-minute expiry** timestamp in MongoDB.
  - Sends a reset link (`<FRONTEND_URL>/?reset_token=...`) via Gmail SMTP over SSL (`smtp.gmail.com:465`).
  - Automatically switches the UI to the password reset view when `?reset_token=` is present in the URL.
- **User Profile:** Displays account details, supports uploading a local profile avatar (up to 5 MB, stored in `localStorage` under `rv_profile_photo`), and handles logout.

### 2. YOLOv11 Object Detection
- Powered by **Ultralytics YOLOv11** (`yolo11n.pt`) with a confidence threshold of `0.25`.
- Runs inference asynchronously via `asyncio.to_thread` so the FastAPI event loop stays responsive.
- Returns image dimensions (`image_width`, `image_height`), total detected object `count`, and each detection's `label`, `confidence` score, and `[x1, y1, x2, y2]` bounding box coordinates.

### 3. Gemini Multimodal Vision Chat
- Powered by the official **Google GenAI SDK** (`google-genai`), defaulting to `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`).
- Supports **JPG, PNG, and WEBP** images up to **10 MB**, questions up to **2,000 characters**, and multi-turn follow-up questions using recent chat history (up to the last 4 turns on the backend; frontend sends up to 8 messages).
- System-prompted to reply concisely (1–4 sentences) in natural **English or Hindi** (matching the user's question language) without Markdown symbols so replies read cleanly aloud.

### 4. Live Camera & Hands-Free Voice Conversation
- **Live Camera Stream:** Uses `navigator.mediaDevices.getUserMedia` (`facingMode: "environment"`), captures JPEG frames (`0.88` quality) on demand, and sends them directly to `/vision-chat`.
- **Voice Conversation Loop:** Uses the browser **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition` defaulting to `hi-IN`) for speech-to-text and `window.speechSynthesis` for text-to-speech, cycling automatically through `listening` → `thinking` → `speaking` states until stopped.

### 5. Multi-Image Workspace & Image Processing Studio
- **Batch Image Queue:** Drag-and-drop or browse up to **20 images** at a time (JPG/PNG/WEBP, max 10 MB each) with duplicate detection and thumbnail switching.
- **Image Processing Studio:** Browser-side visual preview filters (`Original`, `Grayscale`, `Contrast`, `Blur`) using CSS filters without modifying the original image file.
- **Session Overview (`Detection History`):** Displays the active session's YOLO detection results and AI chat messages.

---

## Tech Stack

### Backend (`backend/`)
| Category | Technology / Package | Version |
| :--- | :--- | :--- |
| Web Framework | FastAPI | `0.162.0` |
| ASGI Server | Uvicorn (`uvicorn[standard]`) | `0.54.0` |
| Object Detection | Ultralytics (`yolo11n.pt`) | `8.4.187` |
| Multimodal AI | Google GenAI (`google-genai`) | `2.33.0` |
| Database Driver | PyMongo (`AsyncMongoClient`) + `dnspython` | `4.20.1` / `2.9.2` |
| Image Processing | Pillow (`PIL`) | `13.0.0` |
| Auth & Hashing | `PyJWT` + `pwdlib[argon2]` | `2.15.1` / `0.3.1` |
| Validation | Pydantic + `email-validator` | `2.14.1` / `2.3.0` |
| Configuration & TLS | `python-dotenv` + `certifi` | `1.2.4` / `2026.11.20` |
| Multipart Uploads | `python-multipart` | `0.0.32` |

### Frontend (`ai-robotic-vision/`)
| Category | Technology / Package | Version |
| :--- | :--- | :--- |
| UI Library | React & React DOM | `^19.3.1` |
| Build Tool & Dev Server | Vite + `@vitejs/plugin-react` | `^8.3.4` / `^6.1.2` |
| Linter | Oxlint (`oxlint`) | `^1.88.0` |
| Type Definitions | `@types/react`, `@types/react-dom` | `^19.3.0` |
| Browser APIs | `getUserMedia`, Canvas API, Web Speech API (`SpeechRecognition` & `speechSynthesis`) | Built-in |

---

## Folder Structure

```text
Robotic Website/
├── .gitignore                        # Ignores venvs (.venv*, venv/), .env, node_modules/, dist/, logs
├── README.md                         # Full project documentation (this file)
├── requirements.txt                  # Root pip entrypoint (-r backend/requirements.txt)
│
├── ai-robotic-vision/                # React + Vite frontend application
│   ├── .gitignore                    # Frontend-specific ignore rules
│   ├── .oxlintrc.json                # Oxlint configuration (react & oxc plugins)
│   ├── index.html                    # HTML entry point (#root, favicon, title)
│   ├── package.json                  # Frontend scripts & dependencies
│   ├── package-lock.json             # Locked npm dependency tree
│   ├── vite.config.js                # Vite configuration (@vitejs/plugin-react)
│   ├── README.md                     # Default Vite + React template notes
│   ├── public/
│   │   ├── favicon.svg               # App icon
│   │   └── icons.svg                 # SVG icon sprite
│   └── src/
│       ├── main.jsx                  # ReactDOM root mount (<StrictMode><App /></StrictMode>)
│       ├── index.css                 # Base global styles
│       ├── App.jsx                   # Main workspace (Dashboard, Studio, YOLO, Chat, Live Camera, Profile, History)
│       ├── App.css                   # Main workspace & responsive layout styles
│       ├── Auth.jsx                  # Login, Signup, Forgot Password, and Reset Password UI
│       ├── Auth.css                  # Authentication screen styles
│       ├── assets/                   # Static images/logos (hero.png, react.svg, vite.svg)
│       └── editer/                   # Earlier/backup versions of frontend components
│           ├── App.jsx
│           ├── App.css
│           └── Auth.jsx
│
├── backend/                          # FastAPI AI & Auth backend
│   ├── main.py                       # FastAPI app, CORS, lifespan MongoDB ping, /detect, /vision-chat
│   ├── auth.py                       # /auth/* router (signup, login, forgot-password, reset-password)
│   ├── t.py                          # Standalone MongoDB Atlas connection & IP diagnostic script
│   ├── requirements.txt              # Pinned Python dependencies for the backend
│   ├── .env.example                  # Template for environment variables
│   ├── .env                          # Local secrets (gitignored — do not commit)
│   └── yolo11n.pt                    # Pre-trained YOLOv11 nano model weights (~5.6 MB)
│
├── Code runer/                       # Local run notes & quick-reference commands
│   ├── .text                         # Step-by-step terminal run instructions (Hinglish)
│   ├── dbconnectd.txt                # Uvicorn startup command note
│   └── dection                       # Python 3.13 venv activation note
│
├── input/                            # Sample input images (1.jpeg, 2.jpeg)
├── output/                           # Sample output/reference images (1.png – 20.png, JPEGs)
└── WorkFlow/                         # UI/workflow screenshots & visual documentation
```

---

## Architecture & Data Flow

1. **Frontend (`http://localhost:5173`)** checks `localStorage` (`rv_auth`) and URL query parameters (`?reset_token=...`).
   - Unauthenticated users or users opening a reset link are routed to `Auth.jsx`.
   - Authenticated users enter the main workspace in `App.jsx` with sidebar navigation across **Dashboard**, **Image Processing**, **Object Detection**, **AI Image Chat**, **Live Camera**, **Detection History**, and **My Profile**.
2. **Backend (`http://127.0.0.1:8000`)** connects to MongoDB on startup via FastAPI's `lifespan` context manager using `AsyncMongoClient` + `certifi` TLS CA certificates.
3. **CORS Middleware** allows requests from `http://localhost:5173` and `http://127.0.0.1:5173`.
4. **Object Detection Flow:** Frontend sends `multipart/form-data` (`file`) to `POST /detect` → FastAPI validates size/image format → Pillow opens RGB image → YOLOv11 (`yolo11n.pt`) predicts bounding boxes → JSON returned and rendered with confidence bars.
5. **Vision Chat / Live Camera Flow:** Frontend sends `image` (either uploaded file or captured camera JPEG), `question`, and `history` to `POST /vision-chat` → FastAPI validates image/question and invokes `genai.Client.models.generate_content` → JSON response (`answer`, `speech_text`) displayed in chat and spoken aloud if voice conversation mode is active.

---

## Backend API Reference

Interactive Swagger documentation is available at **`http://127.0.0.1:8000/docs`** while the backend is running.

### System & Health Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Returns backend readiness message (`{"message": "RoboVision AI backend is running", "status": "ready"}`). |
| `GET` | `/health` | Health check (`{"status": "ok"}`). |
| `GET` | `/mongodb-test` | Pings MongoDB admin database and returns connection status + configured database name. |

### Vision AI Endpoints

| Method | Endpoint | Request Body | Response |
| :--- | :--- | :--- | :--- |
| `POST` | `/detect` | `multipart/form-data`: `file` (image, max 10 MB) | `filename`, `image_width`, `image_height`, `count`, `detections` (`[{ label, confidence, box }]`) |
| `POST` | `/vision-chat` | `multipart/form-data`: `image` (JPG/PNG/WEBP, max 10 MB), `question` (1–2000 chars), `history` (JSON string, optional) | `answer`, `speech_text`, `model`, `filename` |

### Authentication Endpoints (`/auth`)

| Method | Endpoint | Request Body (JSON) | Behavior & Response |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/signup` | `{ name, email, password }` | Validates password >= 8 chars, checks duplicate email (`409`), hashes password, inserts user (`200` with `user_id`). |
| `POST` | `/auth/login` | `{ email, password }` | Verifies email & Argon2 password hash (`401` on failure), returns `access_token` (JWT, 60 min), `token_type`, and `user` (`id`, `name`, `email`). |
| `POST` | `/auth/forgot-password` | `{ email }` | Always returns a generic confirmation message; if user exists, stores SHA-256 reset token hash (30 min TTL) and emails reset link via Gmail SMTP. |
| `POST` | `/auth/reset-password` | `{ token, new_password }` | Validates `new_password` >= 8 chars, matches SHA-256 `reset_token_hash` with non-expired `reset_token_expires_at`, updates password, and clears token fields. |

---

## MongoDB Data Model

Database name defaults to **`robovision_db`** (`MONGODB_DATABASE`).

### Collection: `users`
```json
{
  "_id": "ObjectId",
  "name": "String",
  "email": "String (lowercased)",
  "password": "String (Argon2 hash via pwdlib)",
  "created_at": "ISODate (UTC)",
  "reset_token_hash": "String (optional, SHA-256 hex digest)",
  "reset_token_expires_at": "ISODate (optional, UTC, +30 minutes)"
}
```

---

## Environment Variables

Create `backend/.env` by copying `backend/.env.example`:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for `/vision-chat`) | — | Google Gemini API key used by `google-genai`. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model ID used for vision chat. |
| `MONGODB_URI` | Yes | — | MongoDB connection string (e.g., MongoDB Atlas `mongodb+srv://...`). |
| `MONGODB_DATABASE` | No | `robovision_db` | Target MongoDB database name. |
| `JWT_SECRET_KEY` | Yes (for auth) | — | Secret key used to sign/verify HS256 JWT tokens. |
| `SMTP_EMAIL` | Yes (for password reset) | — | Gmail address used to send password reset emails. |
| `SMTP_APP_PASSWORD` | Yes (for password reset) | — | Gmail App Password for `smtp.gmail.com` SSL (port `465`). |
| `FRONTEND_URL` | No | `http://localhost:5173` | Base URL embedded in password reset links (`/?reset_token=...`). |

---

## Prerequisites

- **Python** 3.10+ (tested on Windows with virtual environments)
- **Node.js** 18+ and **npm**
- **MongoDB** (MongoDB Atlas cluster or local MongoDB instance; ensure your IP is allowlisted in Atlas Network Access)
- **Google Gemini API Key**
- *(Optional, for password reset emails)* Gmail account with an **App Password** enabled

---

## Installation & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/Siddharth7870/robovision-ai.git
cd robovision-ai
```

### 2. Backend Setup (`backend/`)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create your environment file from the template:
```powershell
Copy-Item .env.example .env
```
Open `backend/.env` and fill in your real values (`GEMINI_API_KEY`, `MONGODB_URI`, `JWT_SECRET_KEY`, `SMTP_EMAIL`, `SMTP_APP_PASSWORD`, `FRONTEND_URL`).

*(Optional)* Test your MongoDB connection and public IP allowlist using the diagnostic script:
```powershell
python t.py
```

### 3. Frontend Setup (`ai-robotic-vision/`)
In a second terminal from the repository root:
```powershell
cd ai-robotic-vision
npm install
```

---

## Running the Application

You need **two terminals** running simultaneously (one for the backend, one for the frontend):

### Terminal 1 — Start FastAPI Backend
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python -m uvicorn main:app --reload
```
- API URL: `http://127.0.0.1:8000`
- Interactive Docs: `http://127.0.0.1:8000/docs`

### Terminal 2 — Start React + Vite Frontend
```powershell
cd ai-robotic-vision
npm run dev
```
- Web App URL: `http://localhost:5173`

---

## Frontend Scripts & Linting

Run inside `ai-robotic-vision/`:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite development server with HMR (`http://localhost:5173`). |
| `npm run build` | Builds production bundle into `ai-robotic-vision/dist/`. |
| `npm run preview` | Locally previews the production build. |
| `npm run lint` | Runs `oxlint` using `.oxlintrc.json` rules (`react/rules-of-hooks`, `react/only-export-components`). |

---

## Browser Requirements & Known Notes

- **Voice Input & TTS:** Continuous voice conversation relies on `window.SpeechRecognition` / `window.webkitSpeechRecognition` and `window.speechSynthesis`. **Google Chrome** provides the most reliable support for Web Speech APIs.
- **Camera Access:** `navigator.mediaDevices.getUserMedia` requires `localhost` or an **HTTPS** origin and browser camera permission.
- **Backend URL Configuration:** `API_URL` is currently set to `http://127.0.0.1:8000` in [ai-robotic-vision/src/App.jsx](ai-robotic-vision/src/App.jsx) and [ai-robotic-vision/src/Auth.jsx](ai-robotic-vision/src/Auth.jsx). If deploying to a remote server, update `API_URL` and `allow_origins` in [backend/main.py](backend/main.py).
- **Session History:** Detection results and chat transcripts shown under **Detection History** are stored for the active browser session; persistent database history is not yet implemented.
- **`src/editer/` Folder:** Contains earlier/backup versions of `App.jsx`, `App.css`, and `Auth.jsx` and is not imported by `src/main.jsx`.
