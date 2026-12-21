# TrackSure – Fog Mode

**Never Miss Your Next Train.**

TrackSure is a smart railway connection planning and risk-analysis application designed to help passengers understand whether they can catch their connecting train when unexpected delays occur, particularly during winter fog conditions.

- **Repository:** [https://github.com/shivambhardwaj70/TrackSure](https://github.com/shivambhardwaj70/TrackSure)
- **Demo Video:** [Watch the TrackSure Demo on YouTube](https://www.youtube.com/watch?v=3nnHaNBSlr0)

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Problem Statement](#2-problem-statement)
- [3. Solution & Implemented Features](#3-solution--implemented-features)
- [4. Technology Stack](#4-technology-stack)
- [5. Architecture Diagram](#5-architecture-diagram)
- [6. Backend Architecture & API Reference](#6-backend-architecture--api-reference)
- [7. Frontend Documentation](#7-frontend-documentation)
- [8. AWS Implementation Details](#8-aws-implementation-details)
- [9. Installation & Local Setup](#9-installation--local-setup)
- [10. Environment Variables](#10-environment-variables)
- [11. Testing & Verification](#11-testing--verification)
- [12. Project Structure](#12-project-structure)
- [13. Future Improvements](#13-future-improvements)

---

## 1. Project Overview

When booking multi-train journeys, scheduled timetable gaps rarely reflect real-world operating conditions. TrackSure calculates a passenger's **actual connection buffer** at the transfer junction by accounting for:

1. **First train's arrival delay** at the exact transfer station (`Expected Arrival - Scheduled Arrival`).
2. **Connecting train's departure delay** at the transfer station (`Expected Departure - Scheduled Departure`).
3. **Required platform transfer time** (walking and platform change duration).
4. **Remaining connection buffer** (`Connecting Expected Departure - Incoming Expected Arrival - Transfer Time`).

Using this effective buffer, TrackSure classifies the connection into **LOW**, **MEDIUM**, **HIGH**, or **MISSED** risk with clear human-readable explanations. When the connection is **HIGH** or **MISSED**, TrackSure searches for and ranks **alternative connecting trains** departing later from the same transfer station toward the passenger's destination.

---

## 2. Problem Statement

During winter months across North India, dense fog frequently causes long-distance trains to run hours behind schedule. Passengers with connecting trains face a difficult decision at transfer junctions:

- **Scheduled gaps are misleading:** A 60-minute scheduled layover looks safe on paper, but a 40-minute incoming fog delay combined with a 15-minute platform transfer leaves only 5 minutes of real buffer.
- **Train-wide delays are inaccurate:** A train's delay at its current en-route location is not necessarily its expected delay at the passenger's transfer station, where schedule recovery or further congestion can change arrival times.
- **Overnight & timezone edge cases:** Late-night connections crossing midnight are easy to miscalculate manually.
- **No backup visibility:** When a connection becomes infeasible, passengers need a quick way to see safer later trains on the same transfer-to-destination corridor.

A delay-aware connection planning system solves this by computing transfer-station-specific buffers, classifying risk transparently, and surfacing safer alternatives before the passenger is stranded.

---

## 3. Solution & Implemented Features

Every feature below is verified against the current codebase:

1. **Smart Fog Mode & Connection Buffer Calculation (`POST /calculate-risk`)**
   - *How it works:* Converts all ISO-8601 timestamps (with explicit UTC offsets like `+05:30`) to UTC epoch milliseconds, preventing local-machine timezone drift and handling midnight-crossing journeys accurately. Uses `Connecting Expected Departure - Incoming Expected Arrival - Required Transfer Time` when live connecting departure data is available, or falls back to scheduled departure and manual delay input.
   - *Problem solved:* Eliminates mental math errors during delays and overnight transfers.

2. **Arrival & Departure Delay Analysis (`POST /calculate-delay`)**
   - *How it works:* Supports `mode: "arrival"` (default, for the incoming train) and `mode: "departure"` (for the connecting train). Matches the exact halting transfer station on the train's route and computes `expected - scheduled` in minutes (supporting late, on-time `0`, and early negative delays). Never substitutes arrival delay for departure delay or fabricates missing ETAs.
   - *Problem solved:* Gives transfer-station-specific delay estimates rather than generic train-wide delays.

3. **Connection Risk Assessment (`LOW`, `MEDIUM`, `HIGH`, `MISSED`)**
   - *How it works:* Evaluates the computed buffer against project-defined illustrative thresholds:
     - `>= 30` min → `LOW`
     - `15–29` min → `MEDIUM`
     - `1–14` min → `HIGH`
     - `<= 0` min → `MISSED`
   - *Problem solved:* Translates raw minute calculations into clear, actionable risk levels and plain-English messages.

4. **Alternative Connecting Train Recommendations (`POST /recommend-alternatives`)**
   - *How it works:* When risk is `HIGH` or `MISSED`, queries RailRadar's trains-between-stations endpoint (including next-day lookup for late-evening arrivals), verifies that each candidate halts at the transfer station and reaches the destination downstream (`to.sequence > from.sequence`), excludes the incoming train, early departures, and `MISSED` buffers, and ranks results (`LOW` → `MEDIUM` → `HIGH`, then earliest departure). Users can click **Select This Train** on the dashboard to recalculate risk without altering their incoming train or transfer station.
   - *Problem solved:* Helps travelers quickly identify safer backup trains when their original connection is at risk.

5. **RailRadar API Integration & Data Freshness Tracking**
   - *How it works:* Integrates with `https://api.railradar.in` via backend Lambda services using header-based Bearer authentication (`TRAIN_API_KEY`). Every response clearly tags freshness as `LIVE`, `SCHEDULED`, `SAMPLE`, or `UNAVAILABLE` so scheduled timetable data is never misrepresented as live telemetry.
   - *Problem solved:* Keeps API credentials secure on the backend and ensures transparent data reliability.

6. **Interactive React Frontend & DynamoDB History Persistence**
   - *How it works:* A 4-page React + Vite SPA (`/`, `/plan`, `/trains`, `/dashboard`) communicates with the backend via Axios (`src/services/api.js`), while `POST /calculate-risk` persists calculations best-effort to DynamoDB (`RiskCalculationsTable`) and `GET /history` queries recent records newest-first with cursor pagination.
   - *Problem solved:* Provides an end-to-end interactive UI with persistent calculation history.

---

## 4. Technology Stack

| Category | Technologies & Details |
| --- | --- |
| **Frontend** | React 18 (`react`, `react-dom`), Vite 6 (`vite`, `@vitejs/plugin-react`), JavaScript (ES Modules), Tailwind CSS v4 (`tailwindcss`, `@tailwindcss/vite`), React Router DOM v7 (`react-router-dom`), Axios (`axios`), Lucide React (`lucide-react`) |
| **Backend** | Node.js 24 (`>=24.0.0`, ES Modules), zero external npm runtime frameworks (no Express.js — modular Lambda handlers, pure service layer, validators, repository layer, and structured logger) |
| **AWS & Serverless** | AWS Lambda (`nodejs24.x`, `arm64`), Amazon API Gateway HTTP API (`AWS::Serverless::HttpApi`), Amazon DynamoDB (`RiskCalculationsTable` with `PAY_PER_REQUEST`, SSE, PITR), AWS SAM (`backend/template.yaml`), AWS SAM CLI (`sam local start-api`), DynamoDB Local (Docker `amazon/dynamodb-local`), Amazon CloudWatch Logs (14-day retention) |
| **External Integration** | RailRadar API (`https://api.railradar.in`) for live train running status, timetables, and trains between stations |
| **Testing** | Node.js built-in test runner (`node --test` via `npm --prefix backend test`: **74/74 tests passing** across **17 suites**), `node --check` (`npm --prefix backend run check`), `sam validate --lint --region ap-south-1`, Vite production build (`npm run build`) |

---

## 5. Architecture Diagram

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

- **Local vs. Cloud:** TrackSure is currently operated as a **local-first application** using AWS SAM CLI (`sam local start-api`) and **Docker + DynamoDB Local**. It has **not** been deployed to AWS cloud infrastructure; dashed arrows represent the target AWS DynamoDB integration defined in `backend/template.yaml`.

---

## 6. Backend Architecture & API Reference

### Backend Layers (`backend/src/`)

- **Handlers (`handlers/`):** Parse API Gateway HTTP API events (including `isBase64Encoded` bodies and `OPTIONS` preflight), invoke validators and services, log structured JSON events, and return uniform CORS-enabled JSON responses.
- **Validators (`validators/`):**
  - `riskValidator.js`: Strictly validates ISO-8601 timestamps with explicit timezones (`Z` or `±HH:MM`), rejects calendar rollovers (e.g., Feb 30), checks `scheduledDeparture >= scheduledArrival`, validates non-negative finite numbers, and parses optional `expectedDeparture`.
  - `trainValidator.js`: Validates 5-digit train numbers, `YYYY-MM-DD` dates, transfer station names/codes, `mode` (`"arrival" | "departure"`), and `/recommend-alternatives` payloads.
- **Services (`services/`):**
  - `riskService.js`: Pure buffer calculation (`(effectiveDeparture - arrival) / 60000 - estimatedDelayMinutes - transferMinutes`) and `LOW`/`MEDIUM`/`HIGH`/`MISSED` classification.
  - `trainService.js`: RailRadar HTTP client using native `fetch` with `AbortController` timeouts (8s), Bearer auth, payload unwrapping, and error mapping (`404`, `422`, `429`, `502`, `503`, `504`).
  - `delayService.js`: Station matching (`findTransferStationStop`) and separate `calculateTransferDelay` (arrival) / `calculateDepartureDelay` (departure) functions.
  - `alternativeTrainService.js`: Candidate filtering, route sequence validation, buffer scoring, and ranking.
- **Repository (`repositories/calculationRepository.js`):** Lazy-loads AWS SDK v3 DynamoDB Document Client (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`), switches to `DYNAMODB_ENDPOINT` when configured locally, uses `pk = "CALC"` and `sk = "<createdAt>#<calculationId>"` for newest-first `Query` with base64url `nextToken` pagination, and strips internal keys before returning data.
- **Error Handling & Logging (`utils/`):** `AppError` and `ValidationError` map cleanly to `4xx`/`5xx` JSON responses (`5xx` messages are masked in `response.js`), and `logger.js` emits structured JSON logs without ever logging API keys.

### API Endpoints Summary

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Returns API health status, environment, `dataStatus`, and timestamp |
| `POST` | `/calculate-risk` | Calculates connection buffer & risk level and persists to DynamoDB |
| `GET` | `/history` | Retrieves recent calculations newest-first with cursor pagination |
| `GET` | `/train-details/{trainNumber}` | Fetches scheduled train metadata & route timetable from RailRadar |
| `GET` | `/train-status/{trainNumber}` | Fetches live train running status (optional `?date=YYYY-MM-DD`) |
| `POST` | `/calculate-delay` | Calculates incoming arrival delay or connecting departure delay at transfer station |
| `POST` | `/recommend-alternatives` | Finds and ranks safer alternative connecting trains after expected arrival |

### Endpoint Details & Examples

#### `GET /health`
- **Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "fog-mode-backend",
    "environment": "development",
    "dataStatus": "SAMPLE",
    "timestamp": "2026-12-20T14:55:52.261Z"
  }
  ```

#### `POST /calculate-risk`
- **Required fields:** `scheduledArrival`, `scheduledDeparture`, `estimatedDelayMinutes`, `transferMinutes` (or auto-delay fields `trainNumber`, `transferStation`, `journeyDate` when `estimatedDelayMinutes` is omitted). Optional: `expectedDeparture` (connecting train's live expected departure), `dataStatus`.
- **Example Request:**
  ```json
  {
    "scheduledArrival": "2026-12-20T10:00:00+05:30",
    "scheduledDeparture": "2026-12-20T11:00:00+05:30",
    "expectedDeparture": "2026-12-20T11:25:00+05:30",
    "estimatedDelayMinutes": 40,
    "transferMinutes": 15,
    "dataStatus": "LIVE"
  }
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "bufferMinutes": 30,
    "riskLevel": "LOW",
    "message": "30 minutes remain after transfer time. Connection looks comfortable.",
    "dataStatus": "LIVE"
  }
  ```

#### `GET /history?limit=20&nextToken=<cursor>`
- **Query params:** Optional `limit` (`1–50`, default `20`), optional `nextToken` (base64url cursor).
- **Example Response (`200 OK`):**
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
        "createdAt": "2026-12-20T14:55:54.833Z"
      }
    ],
    "count": 1,
    "nextToken": null
  }
  ```

#### `GET /train-details/{trainNumber}`
- **Path param:** 5-digit `trainNumber` (e.g., `12919`).
- **Example Response (`200 OK`):**
  ```json
  {
    "trainNumber": "12919",
    "trainName": "Malwa SF Express",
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

#### `GET /train-status/{trainNumber}?date=YYYY-MM-DD`
- **Path param:** 5-digit `trainNumber`; optional query param `date` (`YYYY-MM-DD`).
- **Example Response (`200 OK`):**
  ```json
  {
    "trainNumber": "12919",
    "trainName": "Malwa SF Express",
    "journeyDate": "2026-12-20",
    "runningStatus": "running",
    "delayMinutes": 8,
    "currentStation": { "stationCode": "INDB", "stationName": "Indore Jn" },
    "scheduledArrival": null,
    "expectedArrival": null,
    "stations": [],
    "dataStatus": "LIVE",
    "source": "RailRadar",
    "lastUpdated": "2026-12-20T13:03:26+05:30",
    "message": "Live train running status retrieved."
  }
  ```

#### `POST /calculate-delay`
- **Required fields:** `trainNumber`, `transferStation`, `journeyDate`. Optional: `mode` (`"arrival"` default, or `"departure"`).
- **Example Request (`mode: "departure"`):**
  ```json
  {
    "trainNumber": "12615",
    "transferStation": "BPL",
    "journeyDate": "2026-12-20",
    "mode": "departure"
  }
  ```
- **Example Response (`200 OK`):**
  ```json
  {
    "trainNumber": "12615",
    "trainName": "Grand Trunk Express",
    "transferStation": "BPL",
    "transferStationName": "Bhopal Jn",
    "journeyDate": "2026-12-20",
    "scheduledDeparture": "2026-12-21T18:45:00+05:30",
    "expectedDeparture": "2026-12-21T19:10:00+05:30",
    "delayMinutes": 25,
    "source": "RailRadar",
    "lastUpdated": "2026-12-20T20:24:59+05:30",
    "dataStatus": "LIVE",
    "message": "Train is expected to depart 25 minutes late from Bhopal Jn (BPL)."
  }
  ```

#### `POST /recommend-alternatives`
- **Required fields:** `incomingTrainNumber`, `transferStation`, `destinationStation`, `journeyDate`, `expectedArrival`, `minimumTransferMinutes`.
- **Example Request:**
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
- **Example Response (`200 OK`):**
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

---

## 7. Frontend Documentation

The React SPA (`src/`) is organized around four routes (`src/App.jsx`) wrapped in `JourneyContext` (`src/hooks/JourneyContext.jsx`):

1. **Home (`/` — `HomePage.jsx`):** Presents the TrackSure overview, 3-step *How It Works* workflow, 6 core capabilities, and a static illustrative risk preview (60 min gap, 40 min delay, 15 min transfer → 5 min `HIGH` risk).
2. **Plan Journey (`/plan` — `PlannerPage.jsx` & `JourneyForm.jsx`):**
   - Users enter journey stations, date, and explicit UTC timezone offset (default `+05:30` IST).
   - **First Train (Incoming):** Users can click **Load Route Stations** (`GET /train-details/{trainNumber}`) to pick a halting transfer station and **Auto-Calculate Delay** (`POST /calculate-delay` in `arrival` mode) to populate scheduled arrival and delay, or enter values manually.
   - **Second Train (Connecting):** Users can click **Load Route Stations** to validate that the transfer station halts on the connecting route and the destination is downstream, and click **Auto-Calculate Departure Delay** (`POST /calculate-delay` with `mode: "departure"`) to retrieve scheduled/expected departure and departure delay. Stale expected-departure data is automatically cleared whenever the train, transfer station, or date/time changes.
   - Submitting validates all fields (`src/utils/validation.js`) and calls `POST /calculate-risk` via `JourneyContext`.
3. **Train Lookup (`/trains` — `TrainLookupPage.jsx`):** Standalone lookup interface to test `GET /train-details/{trainNumber}` and `GET /train-status/{trainNumber}?date=...`, displaying data freshness badges, delay summary, and station-by-station timetables.
4. **Dashboard (`/dashboard` — `DashboardPage.jsx`):** Renders `JourneySummary`, `RiskCard`, `BufferCard`, `TrainCard`s, and `DataSourceBadge`. When risk is `HIGH` or `MISSED`, `AlternativeTrainsSection` lets users click **Find Alternative Trains** (`POST /recommend-alternatives`) and click **Select This Train** to replace the connecting train and recalculate risk via `/calculate-risk`.

*(Note: `GET /history` is implemented and verified on the backend API; a dedicated frontend `/history` UI page is planned for a future iteration.)*

---

## 8. AWS Implementation Details

TrackSure is built around AWS serverless tools and services so the same codebase can run locally during development and deploy cleanly via SAM if desired later:

| Tool / Service | Role in TrackSure | Why Selected & Local Usage |
| --- | --- | --- |
| **AWS SAM (`template.yaml`)** | Infrastructure-as-Code defining all 7 Lambda functions, HTTP API, DynamoDB table, IAM policies, and CloudWatch log groups | Single declarative template keeps local emulation and cloud architecture aligned |
| **AWS SAM CLI (`sam local`)** | Emulates API Gateway and executes Node.js 24 Lambda functions locally in Docker | Enables local end-to-end testing on `http://localhost:3000` with `--env-vars .env.local.json` |
| **AWS Lambda (`nodejs24.x`, `arm64`)** | Hosts the 7 isolated handlers (`Health`, `CalculateRisk`, `History`, `GetTrainStatus`, `GetTrainDetails`, `CalculateDelay`, `RecommendAlternatives`) | Event-driven, pay-per-request compute with Node.js 24 native `fetch` and bundled AWS SDK v3 |
| **Amazon API Gateway (`AWS::Serverless::HttpApi`)** | Routes HTTP requests and handles CORS preflight (`OPTIONS`) | Lower latency and lower cost than REST API for JSON endpoints |
| **Amazon DynamoDB / DynamoDB Local** | Stores risk calculation history (`RiskCalculationsTable` with `pk`/`sk` keys, `PAY_PER_REQUEST`, SSE, PITR) | Locally emulated via Docker (`amazon/dynamodb-local`); `calculationRepository.js` uses `DYNAMODB_ENDPOINT` locally and defaults to IAM credentials in AWS |

> **Deployment status:** TrackSure has **not** been deployed to AWS. All development and verification have been completed locally using SAM Local, Docker, DynamoDB Local, and live RailRadar API calls.

---

## 9. Installation & Local Setup

### Prerequisites
- **Node.js `>= 24.0.0`** and **npm**
- **Docker Desktop** (for DynamoDB Local and SAM Local Lambda containers)
- **AWS SAM CLI**
- **AWS CLI** (used only with dummy `local` credentials to create the local DynamoDB table)

### Step 1: Clone the repository & install frontend dependencies

```bash
git clone https://github.com/shivambhardwaj70/TrackSure.git
cd TrackSure
npm install
```

*(The `backend/` package uses built-in Node.js 24 modules and AWS SDK v3 provided by the Lambda runtime, so it requires no `npm install`.)*

### Step 2: Start Docker & DynamoDB Local

```bash
docker run -d \
  --name tracksure-dynamodb \
  -p 8000:8000 \
  amazon/dynamodb-local
```

Create the local `RiskCalculationsTable`:

```bash
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local aws dynamodb create-table \
  --table-name RiskCalculationsTable \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1 \
  --endpoint-url http://localhost:8000
```

### Step 3: Configure local backend credentials (`backend/.env.local.json`)

```bash
cd backend
cp env.local.json .env.local.json
chmod 600 .env.local.json
```

Open `backend/.env.local.json` in your editor and replace `rg_YOUR_RAILRADAR_API_KEY` with your RailRadar API key in all four train-data function blocks (`GetTrainStatusFunction`, `GetTrainDetailsFunction`, `CalculateDelayFunction`, `RecommendAlternativesFunction`).

### Step 4: Build & start the SAM Local API

```bash
cd backend
sam validate --lint --region ap-south-1
sam build --region ap-south-1
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

On **macOS Docker Desktop** (if `/var/run/docker.sock` does not exist):

```bash
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock \
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

*(On Linux Docker, add `--add-host host.docker.internal:host-gateway` if `host.docker.internal` does not resolve.)*

### Step 5: Configure & start the React frontend

In a new terminal at the repository root:

```bash
cp .env.example .env
```

Update `.env`:

```env
VITE_API_BASE_URL=http://localhost:3000
VITE_USE_MOCK_API=false
```

Start Vite:

```bash
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## 10. Environment Variables

### Frontend (`.env` — see `.env.example`)

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:3000` | Base URL for the SAM Local API (or API Gateway) |
| `VITE_USE_MOCK_API` | `false` | Set `true` only to run `/calculate-risk` with local mock data without a backend |

### Backend (`backend/.env.local.json` — see `backend/.env.example` & `backend/env.local.json`)

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NODE_ENV` | All functions | Runtime environment (`development` locally, `production` in SAM template) |
| `ALLOWED_ORIGIN` | All functions | CORS origin allowed by API handlers (default `http://localhost:5173`) |
| `DATA_STATUS` | Risk/Health/History | Default status label (`SAMPLE`, `LIVE`, `STALE`, or `UNKNOWN`) |
| `LOG_LEVEL` | All functions | JSON logger threshold (`debug`, `info`, `warn`, `error`) |
| `TABLE_NAME` | `CalculateRiskFunction`, `HistoryFunction` | DynamoDB table name (`RiskCalculationsTable`) |
| `DYNAMODB_ENDPOINT` | `CalculateRiskFunction`, `HistoryFunction` | Set to `http://host.docker.internal:8000` locally; leave empty in AWS |
| `TRAIN_API_BASE_URL` | All 4 RailRadar functions | RailRadar API base URL (`https://api.railradar.in`) |
| `TRAIN_API_KEY` | All 4 RailRadar functions | RailRadar Bearer API key (`rg_...`) |

**Obtaining a RailRadar API Key:** Register on the RailRadar Developer Portal (`https://railradar.in`), generate a free-tier API key (500 requests/month), and store it **only** in gitignored `backend/.env.local.json`. Never commit `.env` or `.env.local.json` to Git.

---

## 11. Testing & Verification

### Automated & CLI Checks

```bash
# 1. Backend unit, handler, DynamoDB, RailRadar, delay, and recommendation tests
npm --prefix backend test

# 2. Backend syntax check (all 18 source files)
npm --prefix backend run check

# 3. AWS SAM template lint & validation
sam validate --lint --region ap-south-1 --template-file backend/template.yaml

# 4. Frontend production build
npm run build
```

### Verified Results

| Check | Result |
| --- | --- |
| `npm --prefix backend test` | **Passed** — **74/74** tests across **17 suites** (`0` failed) using `node --test` |
| `npm --prefix backend run check` | **Passed** — all **18** backend JS files passed `node --check` |
| `sam validate --lint --region ap-south-1` | **Passed** — valid SAM template |
| `sam build --region ap-south-1` | **Passed** — built all **7** `nodejs24.x` (`arm64`) Lambda functions |
| `npm run build` | **Passed** — Vite production build succeeded (`dist/` built in ~650–700ms) |
| Local SAM API (`http://localhost:3000`) | **Passed** — all **7** routes verified returning `HTTP 200`, including live RailRadar data (`12919`, `12615`) and DynamoDB Local persistence |

---

## 12. Project Structure

```text
TrackSure/
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── vite.config.js
├── README.md
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   ├── index.css
│   ├── components/
│   │   ├── common/              # Button.jsx, Card.jsx, Input.jsx
│   │   ├── dashboard/           # AlternativeTrainsSection, BufferCard, DataSourceBadge, JourneySummary, RiskBadge, RiskCard, TrainCard
│   │   ├── journey/             # JourneyForm.jsx
│   │   └── layout/              # Footer.jsx, Layout.jsx, Navbar.jsx
│   ├── data/                    # mockJourney.js
│   ├── hooks/                   # JourneyContext.jsx
│   ├── pages/                   # HomePage.jsx, PlannerPage.jsx, TrainLookupPage.jsx, DashboardPage.jsx, NotFoundPage.jsx
│   ├── services/                # api.js
│   └── utils/                   # risk.js, time.js, validation.js
└── backend/
    ├── .env.example
    ├── .gitignore
    ├── README.md
    ├── env.local.json           # Tracked placeholder template (no secrets)
    ├── package.json
    ├── template.yaml            # AWS SAM template (7 Lambda functions, HttpApi, DynamoDB)
    ├── events/                  # calculate-risk.json
    ├── src/
    │   ├── config/              # env.js
    │   ├── handlers/            # calculateDelay, calculateRisk, getHistory, getTrainDetails, getTrainStatus, health, recommendAlternatives
    │   ├── repositories/        # calculationRepository.js
    │   ├── services/            # alternativeTrainService, delayService, riskService, trainService
    │   ├── utils/               # errors.js, logger.js, response.js
    │   └── validators/          # riskValidator.js, trainValidator.js
    └── tests/                   # alternativeTrains, delayCalculation, departureDelay, handlers, history, riskCalculation, trainData
```

---

## 13. Future Improvements (Planned)

- **Frontend History View:** Add a `/history` UI page consuming `GET /history` with pagination.
- **Improved Live Train Status Integration:** Support multi-provider fallback and richer station platform telemetry when available.
- **More Advanced Connection Risk Prediction:** Incorporate historical fog-season delay patterns and station walking-distance profiles.
- **Additional Railway Data Providers:** Integrate official CRIS/IRCTC feeds if commercial/academic access is obtained.
- **Enhanced Passenger Notifications:** Optional alerts when an incoming train's delay erodes the connection buffer below `HIGH` risk.
- **Cloud Deployment & Monitoring:** Deploy `backend/template.yaml` to AWS (`ap-south-1`) with SSM Parameter Store `SecureString` secrets, CloudWatch alarms, and Vercel frontend hosting.
- **Multi-Leg Journey Planning:** Support journeys with 3+ trains and multiple transfer stations.
