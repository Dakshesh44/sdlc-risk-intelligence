# SDLC Risk Intelligence

A full-stack decision-support prototype for exploring software project risk. Enter a project's scale, schedule, team, and delivery conditions to review risk scores, a suggested lifecycle approach, and a phased plan.

[Open the live demo](https://helixrisk.vercel.app)

> **Project status:** This is an educational decision-support prototype. Treat its scores as exploratory guidance, not calibrated real-world probabilities or a substitute for project review.

## What it does

- Collects structured details about a software project.
- Recommends a lifecycle approach from project details and shows the model's risk scores.
- Shows leading feature contributions with SHAP when available, or a weighted fallback explanation.
- Uses baseline weighted scoring if the bundled model cannot produce a prediction.
- Generates a phased implementation plan, with a local template fallback when the optional external planner is not configured.
- Provides a React dashboard backed by a FastAPI service.

## Run locally

Requires Python 3.10 or newer, Node.js, and npm.

### 1. Start the API

From the repository root:

```bash
python -m venv .venv
```

Activate the environment, then install dependencies and start FastAPI:

```bash
# Windows PowerShell
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate

python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

The API docs are at <http://127.0.0.1:8000/docs>.

### 2. Start the web app

In a second terminal:

```bash
cd frontend
```

Copy .env.example to .env (`Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` on macOS/Linux), then run:

```bash
npm install
npm run dev
```

Vite starts the dashboard and points it at the local API by default.

## Optional implementation-plan provider

The implementation planner uses local templates when no external provider is configured. To enable a compatible chat-completions endpoint, set `IMPLEMENTATION_PLAN_API_KEY` in the backend environment. `IMPLEMENTATION_PLAN_API_URL` and `IMPLEMENTATION_PLAN_MODEL` can override the endpoint and model. Keep real keys in an untracked .env file; never commit them.

## Main API routes

- `POST /predict` — calculate project risk scores and recommendations.
- `POST /implementation-plan` — create a phased delivery plan.
- `POST /feedback` — record feedback on a prediction.
- `GET /model-status` — report whether the bundled model loaded.

## Stack and repository layout

- **Frontend:** React, Vite, Tailwind CSS, Recharts
- **Backend:** Python, FastAPI, Pydantic
- **Prediction:** bundled model with baseline weighted scoring as a fallback; SHAP explanations when available
- `backend/` — API routes, validation, risk scoring, and plan generation
- `frontend/` — dashboard and analysis flows
- `ml/` and `model/` — prediction pipeline and bundled model artifacts
- `data/` — project-risk dataset used by the project

## License

MIT. See [LICENSE](LICENSE).
