# Courtside Lab

A working NBA prediction and team-analytics platform: React + TypeScript frontend,
FastAPI backend, SQLite history, and a chronologically validated scikit-learn model.

Courtside Lab is **analysis and paper prediction only**. It contains no wagering,
deposits, withdrawals, exchange execution, odds shopping, or real-money features.
An LLM is not used to predict outcomes.

## What is included

- **Dashboard** — team records, ratings, league averages, recent finals, upcoming
  games, model accuracy, prediction feed, and data-freshness caveats.
- **Matchup Predictor** — any two of the 30 teams, home/away selectors, search,
  swap, same-team validation, calibrated win probabilities that sum to 100%, a
  predicted winner, projected score, confidence/calibration context, key factors,
  stat comparison, recent form, and explicit data limitations.
- **Teams** — all 30 franchises with record, win %, PPG, points allowed, ORtg,
  DRtg, net rating, pace, home/away splits, last-10 form, and team detail pages
  with a season-by-season net-rating chart.
- **Model Performance** — held-out accuracy, precision, recall, F1, log loss,
  Brier score, ROC AUC, calibration curve, per-season accuracy, candidate-model
  comparison, feature importance, score-model error, and provenance.
- **Prediction History** — every stored live and backtest prediction, with
  filters for team, season, result, and source; actual scores resolve
  automatically after the game is collected.
- **Data pipeline** — cached collection, cleaning/deduplication, leakage-safe
  feature engineering, incremental updates, and conditional retraining.
- **Automated tests** — data integrity and leakage guards, predictor contracts,
  and API integration tests.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Router |
| Backend | FastAPI, Pydantic, SQLAlchemy 2, SQLite |
| ML | scikit-learn, XGBoost, LightGBM, pandas, NumPy, joblib |
| Data | ESPN public site API (schedules/results), Basketball Reference (advanced ratings) |

The browser app is served by FastAPI in production; Vite proxies `/api` during
development.

## Quick start

### 1. Prerequisites

- Python 3.12+
- Node.js 20+
- `uv` is recommended for Python; plain `venv` + `pip` works too.

### 2. Install backend dependencies

From the repository root:

```bash
# Recommended
uv sync

# Or with pip
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

The commands below use `uv run`; if you use an activated virtual environment,
replace `uv run python` with `python`.

### 3. Build the dataset

The first run downloads 11 seasons of schedules plus Basketball Reference pages.
The raw cache is roughly 1 GB and collection typically takes several minutes.

```bash
uv run python collect_data.py
uv run python clean_data.py
uv run python feature_engineering.py
uv run python train_model.py
```

If data and a trained model already exist, a cached rebuild is:

```bash
uv run python update_data.py --skip-collect
```

### 4. Start the backend

```bash
uv run python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

- API docs: <http://127.0.0.1:8000/api/docs>
- Health: <http://127.0.0.1:8000/api/health>
- If `frontend/dist` exists, the built app is available at <http://127.0.0.1:8000>.

### 5. Run the frontend

Development (hot reload, proxies `/api` to port 8000):

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

Production build:

```bash
cd frontend
npm install
npm run build
```

Then restart the backend. FastAPI serves `frontend/dist` at <http://127.0.0.1:8000>
with SPA fallback for client-side routes.

### 6. Run tests

```bash
uv run python -m pytest
```

The suite uses an isolated copy of `data/nba.db`; the working database is never
mutated and live predictions created during tests stay in the temporary copy.
API tests skip cleanly if the pipeline has not been run.

## Updating data

```bash
# Refresh only the active season, rebuild features, retrain if the data changed, sync SQLite
uv run python update_data.py

# Rebuild local processed data without hitting the network
uv run python update_data.py --skip-collect

# Force a retrain even when the feature fingerprint is unchanged
uv run python update_data.py --force-train
```

The trainer fingerprints the processed feature table and reuses the saved model
when nothing changed. `update_data.py` also re-syncs SQLite, which fills actual
scores for predictions whose games have since been played.

## Commands

| Command | Purpose |
|---|---|
| `python collect_data.py [--refresh] [--seasons 2026,2027]` | Fetch and cache raw ESPN/Basketball Reference payloads |
| `python clean_data.py` | Parse teams, games, scores, and advanced ratings into CSVs |
| `python feature_engineering.py` | Build 36 pregame features and chronological splits |
| `python train_model.py [--force]` | Compare 4 models, calibrate, evaluate, save artifacts |
| `python update_data.py` | Incremental refresh + features + conditional training + DB sync |
| `python -m pytest` | Data, predictor, and API tests |
| `python -m uvicorn backend.main:app --port 8000` | API + production frontend host |
| `npm run dev` / `npm run build` (in `frontend/`) | Frontend dev server / production build |

## Model summary

The current artifact (`courtside-v1-...`) is a calibrated Random Forest selected on
uncalibrated validation log loss.

| Metric | Held-out test (2026-27) |
|---|---|
| Games | 205 (through 2026-11-16) |
| Accuracy | 70.7% |
| Precision | 68.0% |
| Recall | 82.1% |
| F1 | 74.4% |
| Log loss | 0.581 |
| Brier score | 0.200 |
| ROC AUC | 0.749 |
| Calibration error | 5.2% |

Splits are strictly chronological: train 2017-18 through 2024-25 (9,521 games),
validation 2025-26 (1,231), test 2026-27 (205 completed games). The test season is
used only for the final report. See [docs/model-evaluation.md](docs/model-evaluation.md)
for the full evaluation and caveats.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Service/model readiness |
| GET | `/api/meta` | Season, data freshness, model version |
| GET | `/api/teams` | All teams plus current-season stats |
| GET | `/api/teams/{team_id}` | Team, recent/upcoming games, season history |
| GET | `/api/stats` | League averages and leaders |
| GET | `/api/dashboard` | Aggregated dashboard payload |
| GET | `/api/games/recent?limit=10` | Recent completed games |
| GET | `/api/games/upcoming?limit=10` | Scheduled games |
| POST | `/api/predict` | `{ "home_team_id": 2, "away_team_id": 18 }` |
| GET | `/api/predictions` | Stored history with filters/pagination |
| GET | `/api/predictions/summary` | Resolved/correct/live counts |
| GET | `/api/model/performance` | Full held-out evaluation |

`POST /api/predict` rejects identical team IDs with HTTP 422. Probabilities are
bounded and sum to 1; the projected score is reconciled with the predicted winner.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `NBA_DB_PATH` | `data/nba.db` | SQLite file location |
| `NBA_SEED_HISTORY` | `1` | Seed the 205 held-out backtest predictions on startup |
| `VITE_API_BASE_URL` | `/api` | Frontend API base URL |

## Data limitations

- Sources are free public endpoints, not an official NBA feed. They can be
  delayed, rate-limited, or temporarily unavailable; cached payloads are used
  when a refresh fails.
- The model sees **pregame team-level form**, not injuries, lineups, trades,
  suspensions, or late scratches.
- Preseason and postseason games are excluded from training and ratings.
- Current-season advanced ratings are display-only; model features use rolling
  form and prior-season ratings to avoid leakage.
- Predictions are calibrated estimates, not guarantees. Accuracy varies by
  season, matchup type, and probability band.
- Live predictions use team state as of the latest collected game; the “next
  scheduled meeting” shown in the UI is informational, not a projection to that
  future date.

## Project structure

```
.
├── collect_data.py / clean_data.py / feature_engineering.py
├── train_model.py / update_data.py
├── backend/
│   ├── main.py                  FastAPI app + static SPA host
│   ├── config.py                paths, seasons, constants
│   ├── api/routes.py            REST endpoints
│   ├── schemas.py               Pydantic request/response models
│   ├── data/                    collection, cleaning, feature engineering
│   ├── models/                  training, artifacts, prediction service
│   ├── database/                SQLAlchemy models, session, sync
│   ├── services/queries.py      read-side queries
│   └── tests/                   pytest suite
├── data/
│   ├── raw/                     cached source payloads (gitignored)
│   └── processed/               cleaned CSVs, manifests, features
├── models/artifacts/latest/     model.joblib, metrics.json, metadata.json
├── frontend/                    React + TypeScript + Tailwind app
└── docs/                        architecture, data dictionary, model evaluation
```

## Further documentation

- [Architecture](docs/architecture.md)
- [Data dictionary](docs/data-dictionary.md)
- [Model evaluation](docs/model-evaluation.md)

## Responsible use

This project is for sports analytics, education, and entertainment. It does not
accept money, offer odds, or execute wagers. If you use its output, treat the
probability as one uncertain estimate among many and do not present it as a
guarantee.





##HOW TO RUN


git clone https://github.com/nihaltalakokulla/NBA-Prediction-Bot.git
cd NBA-Prediction-Bot
uv sync

cd frontend
npm ci
npm run build
cd ..

uv run python collect_data.py
uv run python clean_data.py
uv run python feature_engineering.py
uv run python train_model.py

uv run python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
