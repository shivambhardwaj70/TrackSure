# TrackSure – Smart Train Connection Assistant

> **Winter Hacks 2026 Submission** · Built to help rail passengers evaluate the risk of missing connecting trains when delays hit — especially during winter fog.

*(Note: Some UI labels inside the frontend currently display the project's original hackathon working title, **Fog Mode**.)*

---

## Table of Contents

- [Problem & Solution](#problem--solution)
- [Implemented Features](#implemented-features)
- [Architecture](#architecture)
- [Risk Calculation Logic](#risk-calculation-logic)
- [Tech Stack](#tech-stack)
- [API Reference](#api-reference)
- [Local Setup & Execution](#local-setup--execution)
- [Testing & Verification Results](#testing--verification-results)
- [Data Disclaimer](#data-disclaimer)
- [Demo Video](#demo-video)
- [Scope & Future Improvements](#scope--future-improvements)

---

## Problem & Solution

**The problem:** During winter fog or operational disruptions, passengers booking multi-train journeys struggle to tell whether a delayed incoming train will still leave enough time to walk between platforms and catch the next departure. Simple timetable gaps ignore delays, transfer durations, and overnight (midnight-crossing) dates.

**The solution:** TrackSure takes a passenger's incoming and connecting train schedules, an explicit timezone offset, an estimated incoming delay, and the required platform transfer time. It computes the **true remaining buffer** and classifies the connection into **LOW**, **MEDIUM**, **HIGH**, or **MISSED** risk with a clear explanation — backed by a serverless Node.js 24 backend with DynamoDB history storage (runnable locally via Docker + DynamoDB Local and templated for AWS deployment with AWS SAM).

---

## Implemented Features

### Frontend (`src/`)
- **Landing page (`/`):** Hero section, 3-step *How It Works*, core capabilities, and a clearly labeled static illustrative risk preview (60 min gap, 40 min delay, 15 min transfer → 5 min buffer, `HIGH` risk).
- **Journey Planner (`/plan`):** Controlled form for source, transfer, and destination stations; journey date; explicit UTC offset (default `+05:30` IST); incoming train details; **Load Route Stations** (via `GET /train-details/{trainNumber}`) and **Auto-Calculate Delay** (via `POST /calculate-delay`) with live/scheduled/unavailable indicators and manual delay fallback; connecting train details (supporting midnight-crossing next-day departures); required transfer time; sample-data loader; reset; client-side validation; loading state; and duplicate-submit protection.
- **Risk Analysis Dashboard (`/dashboard`):** Displays journey summary (with overnight indicator), risk badge, data-source badge (`LIVE`, `SCHEDULED`, `SAMPLE`, `STALE`, or `UNKNOWN`), remaining buffer summary, visual layover breakdown bar, incoming/connecting train cards, **Alternative Connecting Trains** finder when risk is `HIGH` or `MISSED` (ranked cards + **Select This Train** recalculation via `/calculate-risk`), stale-data warning banner, loading/error/empty states, and retry/refresh actions.
- **Train Lookup (`/trains`):** Look up scheduled train details (`GET /train-details/{trainNumber}`) and live running status (`GET /train-status/{trainNumber}?date=YYYY-MM-DD`) by 5-digit train number, with data freshness badges (`LIVE`, `SCHEDULED`, `SAMPLE`, `UNAVAILABLE`), station stops table, and loading/empty/error states.
- **API & Mock Mode Separation:** Centralized Axios client (`src/services/api.js`) calling `POST /calculate-risk`, `POST /calculate-delay`, `POST /recommend-alternatives`, `GET /train-details/{trainNumber}`, and `GET /train-status/{trainNumber}`, with local mock mode for risk calculation gated behind `VITE_USE_MOCK_API=true`.
- **Responsive Navigation:** Sticky navbar with active states and collapsible mobile drawer (`Home`, `Plan Journey`, `Train Lookup`, `Dashboard`).

### Backend (`backend/`)
- **Train connection risk calculation (`POST /calculate-risk`):** Strict ISO-8601 + explicit timezone parsing (rejects calendar rollovers like Feb 30 and missing offsets), non-negative finite number checks, midnight-crossing & mixed-timezone support, buffer calculation, and risk classification.
- **Train running status (`GET /train-status/{trainNumber}?date=YYYY-MM-DD`):** Validates 5-digit train number and optional `YYYY-MM-DD` date, queries RailRadar `/v1/trains/{number}/live`, and classifies freshness as `LIVE`, `SCHEDULED`, or `UNAVAILABLE`.
- **Train details & timetable (`GET /train-details/{trainNumber}`):** Validates 5-digit train number, queries RailRadar `/v1/trains/{number}`, and returns scheduled route/metadata labeled `SCHEDULED` (never `LIVE`).
- **Health endpoint (`GET /health`):** Reports service status, environment, `dataStatus`, and timestamp.
- **Calculation history (`GET /history`):** Queries stored calculations newest-first from DynamoDB using `pk = "CALC"` and composite sort key `sk = "<createdAt>#<calculationId>"` with `limit` (`1–50`) and base64url `nextToken` cursor pagination. *(Implemented in the backend API; not yet wired to a frontend UI page.)*
- **Best-effort persistence:** `POST /calculate-risk` writes each calculation to DynamoDB and still returns the risk response if persistence fails transiently.
- **Local DynamoDB & provider configuration:** `DYNAMODB_ENDPOINT` switches the AWS SDK v3 `DynamoDBClient` to DynamoDB Local, while `TRAIN_API_BASE_URL` and `TRAIN_API_KEY` are supplied locally via gitignored `backend/.env.local.json`.
- **Automatic transfer-station delay calculation (`POST /calculate-delay`):** Validates `trainNumber`, `transferStation`, and `journeyDate`; fetches live status from RailRadar; matches the exact halting transfer station on the route (rejecting missing, non-halting, or ambiguous stations); and computes `Delay = Expected arrival at transfer station - Scheduled arrival at transfer station` (supporting late, on-time, and early arrivals) without substituting train-wide delays or fabricating missing ETAs.
- **Auto-delay risk calculation (`POST /calculate-risk`):** Supports both manual `estimatedDelayMinutes` and automatic delay lookup when `trainNumber`, `transferStation`, and `journeyDate` are provided without `estimatedDelayMinutes` (returning `422 LIVE_DELAY_UNAVAILABLE` if live data is missing so the UI can fall back to manual entry).
- **Alternative connecting train recommendations (`POST /recommend-alternatives`):** Queries RailRadar `GET /v1/trains/between/{from}/{to}?date=...&live=true` (including next-day lookup for late-evening arrivals), verifies transfer halt and route order (`to.sequence > from.sequence`), excludes the incoming train, early departures, and `MISSED` buffers, and ranks valid alternatives by `LOW` → `MEDIUM` → `HIGH` risk then earliest departure.
- **Infrastructure as Code (`backend/template.yaml`):** AWS SAM template defining HTTP API Gateway (with CORS preflight handling), seven `arm64` Node.js 24 Lambda functions, least-privilege IAM policies (`PutItem` / `Query`), DynamoDB table (`PAY_PER_REQUEST`, encryption, PITR), and 14-day CloudWatch log retention. *(Current supported workflow is local-first via SAM Local and DynamoDB Local; AWS deployment is not part of the current setup.)*

---

## Architecture

```mermaid
graph TD
    subgraph LocalDev["Local Development Environment"]
        FE["React + Vite Frontend (src/)"]
        DDBLocal["Docker + DynamoDB Local (tracksure-dynamodb :8000)"]
    end

    subgraph AWSLayer["AWS Serverless Architecture (SAM template.yaml — Deployment Target)"]
        APIGW["AWS API Gateway (HTTP API + CORS)"]
        subgraph Lambda["AWS Lambda Backend (Node.js 24, arm64)"]
            HHealth["HealthFunction (GET /health)"]
            HRisk["CalculateRiskFunction (POST /calculate-risk)"]
            HHistory["HistoryFunction (GET /history)"]
            HTrainStatus["GetTrainStatusFunction (GET /train-status/{trainNumber})"]
            HTrainDetails["GetTrainDetailsFunction (GET /train-details/{trainNumber})"]
            HCalcDelay["CalculateDelayFunction (POST /calculate-delay)"]
            HAltTrains["RecommendAlternativesFunction (POST /recommend-alternatives)"]
            Logic["Risk, Train, Delay & Alternative Services"]
        end
        DDB["Amazon DynamoDB (RiskCalculationsTable)"]
    end

    RailRadar["RailRadar External API (api.railradar.in)"]

    FE -->|"REST JSON (/calculate-*, /train-*, /recommend-alternatives)"| APIGW
    APIGW -->|"GET /health"| HHealth
    APIGW -->|"POST /calculate-risk"| HRisk
    APIGW -->|"GET /history"| HHistory
    APIGW -->|"GET /train-status/{trainNumber}"| HTrainStatus
    APIGW -->|"GET /train-details/{trainNumber}"| HTrainDetails
    APIGW -->|"POST /calculate-delay"| HCalcDelay
    APIGW -->|"POST /recommend-alternatives"| HAltTrains
    HRisk -->|"Validate & compute"| Logic
    HCalcDelay -->|"Match station & compute delay"| Logic
    HAltTrains -->|"Filter & rank alternatives"| Logic
    HTrainStatus -->|"Fetch live status"| RailRadar
    HTrainDetails -->|"Fetch timetable"| RailRadar
    HCalcDelay -->|"Fetch live station ETA"| RailRadar
    HAltTrains -->|"Search trains between stations"| RailRadar
    HRisk -.->|"PutItem (deployed AWS)"| DDB
    HHistory -.->|"Query (deployed AWS)"| DDB
    HRisk -->|"PutItem (DYNAMODB_ENDPOINT set)"| DDBLocal
    HHistory -->|"Query (DYNAMODB_ENDPOINT set)"| DDBLocal
```

- Solid arrows show the primary request flow (and local DynamoDB access during development via `sam local` + `env.local.json`).
- Dashed arrows show the target AWS DynamoDB integration defined in `backend/template.yaml`. **TrackSure has not been deployed to AWS cloud infrastructure**; local persistence uses **DynamoDB Local running in Docker**, not a deployed AWS DynamoDB database.

---

## Risk & Automatic Delay Logic

All timestamps are converted to UTC epoch milliseconds using their explicit timezone offset to prevent local-machine drift and handle midnight-crossing or cross-timezone connections accurately.

```text
# Automatic Delay at Transfer Station (Phase 2)
delayMinutes        = (expectedArrivalAtTransfer - scheduledArrivalAtTransfer) / 60000

# Connection Buffer & Risk
scheduledGapMinutes = (scheduledDeparture - scheduledArrival) / 60000
bufferMinutes       = scheduledGapMinutes - estimatedDelayMinutes - transferMinutes
```

- **Transfer Station Validation:** Matches the incoming train's route by exact station code first, then exact name, then unambiguous partial name; rejects stations not on the route (`404`), non-halting pass-through stops (`400`), ambiguous names (`400`), and missing timetables (`422`).
- **Data Freshness:** Returns `LIVE` only when valid ISO-8601 `scheduledArrival` and `expectedArrival` exist at the transfer station; returns `SCHEDULED` or `UNAVAILABLE` (with `delayMinutes: null`) when live ETA is missing, preserving manual delay input as fallback.
- **Alternative Recommendation Algorithm (Phase 3):** For each candidate train between `transferStation` and `destinationStation`, verifies `from.isHalt !== false` and `to.sequence > from.sequence`, excludes the incoming train and departures before `expectedArrival`, computes `connectionBufferMinutes = (connectingDeparture - expectedArrival) / 60000 - minimumTransferMinutes`, excludes `MISSED` (`<= 0`) buffers, and ranks `LOW` → `MEDIUM` → `HIGH` then earliest departure.

### Risk Thresholds

*(Project-defined illustrative thresholds — not official railway safety standards.)*

| Remaining Buffer | Risk Level | Example (60 min gap, 15 min transfer) |
| --- | --- | --- |
| `>= 30` min | `LOW` | `0` min delay → `45` min buffer |
| `15–29` min | `MEDIUM` | `30` min delay → `15` min buffer |
| `1–14` min | `HIGH` | `40` min delay → `5` min buffer |
| `<= 0` min | `MISSED` | `50` min delay → `-5` min buffer |

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, Tailwind CSS v4, React Router DOM v7, Axios, Lucide React |
| **Backend** | Node.js 24 (ES Modules), AWS SDK v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb` provided by Lambda runtime), `node:test` |
| **Serverless / IaC** | AWS SAM (`template.yaml`), Amazon API Gateway (HTTP API), AWS Lambda (`arm64`), Amazon DynamoDB (template definition), CloudWatch structured JSON logs |
| **Local Development** | Docker (`amazon/dynamodb-local`), AWS SAM CLI (`sam local`), AWS CLI (for local table creation) |

---

## API Reference

Base URL is configured in the frontend via `VITE_API_BASE_URL` (e.g., `http://127.0.0.1:3000` for `sam local start-api`).

### `POST /calculate-risk`

**Request:**
```json
{
  "scheduledArrival": "2026-12-20T10:00:00+05:30",
  "scheduledDeparture": "2026-12-20T11:00:00+05:30",
  "estimatedDelayMinutes": 40,
  "transferMinutes": 15
}
```

**Response (`200 OK`):**
```json
{
  "bufferMinutes": 5,
  "riskLevel": "HIGH",
  "message": "Only 5 minutes remain after transfer time.",
  "dataStatus": "SAMPLE"
}
```

**Validation / Error Response (`400` / `405` / `503`):**
```json
{
  "error": "VALIDATION_ERROR",
  "message": "estimatedDelayMinutes cannot be negative.",
  "details": { "field": "estimatedDelayMinutes" }
}
```

### `GET /health`

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "fog-mode-backend",
  "environment": "development",
  "dataStatus": "SAMPLE",
  "timestamp": "2026-12-20T05:00:00.000Z"
}
```

### `GET /history?limit=20&nextToken=<cursor>`

Returns recent calculations stored in DynamoDB (newest first, `limit` `1–50`, internal `pk`/`sk` keys stripped).

**Response (`200 OK`):**
```json
{
  "items": [
    {
      "calculationId": "uuid",
      "scheduledArrival": "2026-12-20T10:00:00+05:30",
      "scheduledDeparture": "2026-12-20T11:00:00+05:30",
      "estimatedDelayMinutes": 40,
      "transferMinutes": 15,
      "bufferMinutes": 5,
      "riskLevel": "HIGH",
      "createdAt": "2026-12-20T05:00:00.000Z"
    }
  ],
  "count": 1,
  "nextToken": null
}
```

### `POST /calculate-delay`

Calculates the incoming train's expected delay at the exact transfer station using RailRadar live running status.

**Request:**
```json
{
  "trainNumber": "12919",
  "transferStation": "BCH",
  "journeyDate": "2026-12-20"
}
```

**Response (`200 OK`):**
```json
{
  "trainNumber": "12919",
  "trainName": "Malwa SF Express",
  "transferStation": "BCH",
  "transferStationName": "Berchha",
  "journeyDate": "2026-12-20",
  "scheduledArrival": "2026-12-20T14:51:00+05:30",
  "expectedArrival": "2026-12-20T14:59:00+05:30",
  "delayMinutes": 8,
  "source": "RailRadar",
  "lastUpdated": "2026-12-20T13:03:26+05:30",
  "dataStatus": "LIVE",
  "message": "Train is expected to arrive 8 minutes late at Berchha (BCH)."
}
```

### `POST /recommend-alternatives`

Searches for safer connecting trains departing from `transferStation` towards `destinationStation` after `expectedArrival + minimumTransferMinutes`.

**Request:**
```json
{
  "incomingTrainNumber": "12919",
  "transferStation": "BPL",
  "destinationStation": "NDLS",
  "journeyDate": "2026-12-20",
  "expectedArrival": "2026-12-20T14:59:00+05:30",
  "minimumTransferMinutes": 15
}
```

**Response (`200 OK`):**
```json
{
  "dataStatus": "LIVE",
  "transferStation": "BPL",
  "destinationStation": "NDLS",
  "alternatives": [
    {
      "trainNumber": "12615",
      "trainName": "Grand Trunk Express",
      "scheduledDeparture": "2026-12-20T18:45:00+05:30",
      "connectionBufferMinutes": 211,
      "riskLevel": "LOW",
      "reason": "Provides a comfortable 211-minute buffer after transfer time."
    }
  ],
  "message": "Found 7 alternative connecting trains."
}
```

### `GET /train-status/{trainNumber}?date=YYYY-MM-DD`

Queries RailRadar (`GET /v1/trains/{number}/live`) and returns normalized running status with explicit freshness (`LIVE`, `SCHEDULED`, or `UNAVAILABLE`).

**Response (`200 OK`):**
```json
{
  "trainNumber": "12919",
  "trainName": "Malwa Express",
  "journeyDate": "2026-12-20",
  "runningStatus": "Running",
  "delayMinutes": 25,
  "currentStation": { "stationCode": "BPL", "stationName": "Bhopal Jn" },
  "scheduledArrival": null,
  "expectedArrival": null,
  "stations": [],
  "dataStatus": "LIVE",
  "source": "RailRadar",
  "lastUpdated": "2026-12-20T07:00:00.000Z",
  "message": "Live train running status retrieved."
}
```

### `GET /train-details/{trainNumber}`

Queries RailRadar (`GET /v1/trains/{number}`) and returns scheduled train metadata and route stops labeled `SCHEDULED` (never `LIVE`).

**Response (`200 OK`):**
```json
{
  "trainNumber": "12919",
  "trainName": "Malwa Express",
  "trainType": "Superfast",
  "sourceStation": "Dr. Ambedkar Nagar",
  "destinationStation": "Shri Mata Vaishno Devi Katra",
  "runningDays": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  "route": [],
  "dataStatus": "SCHEDULED",
  "source": "RailRadar",
  "lastUpdated": "2026-12-20T07:00:00.000Z",
  "message": "Scheduled train details and timetable retrieved."
}
```

### Railway Data Provider & Limitations
- **Provider:** RailRadar API (`https://api.railradar.in`) using header-based `Authorization: Bearer <TRAIN_API_KEY>`.
- **Free tier limits:** 500 requests/month (~10–60 requests/minute), intended for evaluation/hackathon use (`429 RATE_LIMIT_EXCEEDED` when exhausted).
- **Credentials:** Store `TRAIN_API_BASE_URL` and `TRAIN_API_KEY` only in gitignored `backend/.env.local.json` (mode `600`); never commit keys or expose them to the frontend.

---

## Local Setup & Execution

> **Local-first application:** TrackSure is currently run locally using React + Vite, Node.js 24, AWS SAM Local, Docker, DynamoDB Local, and the RailRadar API. AWS cloud deployment is not part of the current project setup.

### Prerequisites
- Node.js `>= 24.0.0` (backend engine requirement) and npm
- Docker Desktop (for DynamoDB Local and SAM local execution)
- AWS SAM CLI
- AWS CLI (used only with dummy local keys to create the local table)

### 1. Install dependencies

The frontend has npm dependencies; the backend has **zero external npm runtime dependencies** (built-in Node.js modules + AWS SDK v3 provided by the Lambda runtime).

```bash
# From repository root (frontend)
npm install
```

### 2. Start Docker & DynamoDB Local

Start the `tracksure-dynamodb` container:

```bash
docker run -d \
  --name tracksure-dynamodb \
  -p 8000:8000 \
  amazon/dynamodb-local
```

Create the local `RiskCalculationsTable` matching `backend/template.yaml`:

```bash
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local aws dynamodb create-table \
  --table-name RiskCalculationsTable \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1 \
  --endpoint-url http://localhost:8000
```

### 3. Configure local RailRadar credentials

Copy the tracked placeholder template to the gitignored local override file and restrict permissions:

```bash
cd backend
cp env.local.json .env.local.json
chmod 600 .env.local.json
```

Open `backend/.env.local.json` in your editor and replace `rg_YOUR_RAILRADAR_API_KEY` with your real RailRadar key in all four train-data function blocks (`GetTrainStatusFunction`, `GetTrainDetailsFunction`, `CalculateDelayFunction`, `RecommendAlternativesFunction`). Never commit `backend/.env.local.json`.

### 4. Start the SAM Local API

```bash
cd backend
sam validate --lint --region ap-south-1
sam build --region ap-south-1
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

On **macOS Docker Desktop** (if `/var/run/docker.sock` is absent and SAM cannot find Docker), use:

```bash
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock \
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

The local API listens on `http://127.0.0.1:3000`. Quick check:

```bash
curl http://127.0.0.1:3000/health
curl "http://127.0.0.1:3000/history?limit=10"
curl "http://127.0.0.1:3000/train-details/12919"
curl "http://127.0.0.1:3000/train-status/12919?date=2026-12-20"

curl -X POST http://127.0.0.1:3000/calculate-delay \
  -H "Content-Type: application/json" \
  -d '{
    "trainNumber": "12919",
    "transferStation": "BCH",
    "journeyDate": "2026-12-20"
  }'

curl -X POST http://127.0.0.1:3000/recommend-alternatives \
  -H "Content-Type: application/json" \
  -d '{
    "incomingTrainNumber": "12919",
    "transferStation": "BPL",
    "destinationStation": "NDLS",
    "journeyDate": "2026-12-20",
    "expectedArrival": "2026-12-20T14:59:00+05:30",
    "minimumTransferMinutes": 15
  }'
```

*(Note: On Linux Docker, pass `--add-host host.docker.internal:host-gateway` if `host.docker.internal` does not resolve. When finished, stop the container with `docker rm -f tracksure-dynamodb`.)*

### 5. Start the React Frontend

In a new terminal at the repository root:

```bash
cp .env.example .env
```

Set `.env` to point at the local SAM API (or enable local mock mode without running SAM/Docker):

```env
VITE_API_BASE_URL=http://127.0.0.1:3000
VITE_USE_MOCK_API=false
```

Start the dev server:

```bash
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`).

---

## Testing & Verification Results

### Commands

```bash
# Backend unit, handler, DynamoDB repository, and endpoint-config tests
cd backend && npm test

# Backend syntax check
cd backend && npm run check

# SAM validation and build
cd backend && sam validate --lint --region ap-south-1 && sam build

# Frontend production build
npm run build
```

### Recorded Results (Latest Runs)

| Check | Result |
| --- | --- |
| `npm --prefix backend test` | **Passed** — `65/65` tests across `16` suites (`0` failed) covering risk thresholds, midnight/timezone math, validation, handler contracts, DynamoDB repository/pagination/endpoint config, RailRadar train lookup, automatic transfer-station delay calculation, and alternative connecting train recommendations |
| `npm --prefix backend run check` | **Passed** — all 18 backend source files syntax-checked |
| `sam validate --lint --region ap-south-1` | **Passed** — `backend/template.yaml` is a valid SAM template |
| `sam build` | **Passed** — built `nodejs24.x` (`arm64`) artifacts for all 7 Lambda functions |
| `npm run build` (frontend) | **Passed** — Vite production build succeeded (`dist/` built in `655ms`) |
| Frontend validation assertions | **Passed** — core risk scenarios, midnight crossing, negative/decimal/missing input checks, and `UNKNOWN` risk normalization verified via Node script (no automated test framework is configured in root `package.json`) |

*(Not yet executed automatically in this workspace: live AWS cloud deployment, end-to-end Docker + `sam local start-api` HTTP round-trips, and automated browser/viewport E2E tests.)*

---

## Data Disclaimer

> **Important:** Train delay inputs in TrackSure are currently **user-provided estimates** and are **not verified live railway data**. The backend defaults to `DATA_STATUS=SAMPLE`, and the frontend explicitly displays sample/illustrative badges so estimated results are never misrepresented as official real-time railway status.

---

## Demo Video

- **Demo Video Link:** _[Placeholder — add uploaded demo video link here]_

---

## Scope & Future Improvements

### Current Scope
- Single-transfer connection risk assessment with explicit timezone offsets.
- Manual delay and transfer-time inputs.
- Full backend persistence & paginated `GET /history` API (tested locally with mocks and configured for DynamoDB Local via Docker).
- Deployment-ready AWS SAM template (`backend/template.yaml`), not yet deployed to AWS.

### Future Improvements
- **Frontend History View:** Add a UI page/panel consuming `GET /history` with pagination.
- **Live Railway Delay Feeds:** Integrate official/authorized real-time train status APIs (setting `dataStatus: "LIVE"` only for verified live data).
- **Alternative Train Suggestions:** Recommend later connecting trains when a connection is classified `HIGH` or `MISSED`.
- **Multi-User Auth & Per-User History:** Add authentication so DynamoDB partition keys scope history per user rather than a global `CALC` partition.
- **Cloud Deployment & CI/CD:** Deploy the SAM stack to AWS and automate frontend/backend test pipelines plus browser E2E tests.
- **Consistent Branding:** Unify remaining "Fog Mode" UI labels in `src/` with the **TrackSure** name.
