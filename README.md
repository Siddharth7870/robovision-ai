# RoboVision AI

An AI-powered robotic vision web application combining **YOLOv11 object detection**, **Google Gemini Vision chat**, and **JWT + MongoDB authentication**, with a **React + Vite** frontend and a **FastAPI** backend.

## Project Structure

```text
Robotic Website/
├── ai-robotic-vision/      # React + Vite frontend
├── backend/                # FastAPI backend (YOLO, Gemini Vision, Auth, MongoDB)
│   ├── main.py             # FastAPI app & detection/vision-chat endpoints
│   ├── auth.py             # Signup, login, forgot/reset password routes
│   ├── requirements.txt    # Backend Python dependencies
│   ├── .env.example        # Environment variable template
│   └── yolo11n.pt          # YOLOv11 nano weights
├── requirements.txt        # References backend/requirements.txt
└── .gitignore
```

## Prerequisites

- **Python** 3.10+ (tested with `.venv` / `backend/venv`)
- **Node.js** 18+ and **npm**
- **MongoDB** URI (e.g., MongoDB Atlas)
- **Google Gemini API Key**

## Setup & Run

### 1. Backend (`backend/`)

1. Create and activate a virtual environment:
   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
2. Install Python dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
3. Configure environment variables:
   - Copy `backend/.env.example` to `backend/.env` and fill in your credentials (`GEMINI_API_KEY`, `MONGODB_URI`, `JWT_SECRET_KEY`, etc.).
4. Start the FastAPI server:
   ```powershell
   python -m uvicorn main:app --reload
   ```
   Backend runs at `http://127.0.0.1:8000` (API docs at `http://127.0.0.1:8000/docs`).

### 2. Frontend (`ai-robotic-vision/`)

1. Open a second terminal and install Node dependencies:
   ```powershell
   cd ai-robotic-vision
   npm install
   ```
2. Start the Vite dev server:
   ```powershell
   npm run dev
   ```
   Frontend runs at `http://localhost:5173`.
