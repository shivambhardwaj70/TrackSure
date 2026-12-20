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
- **Journey Planner (`/plan`):** Controlled form for source, transfer, and destination stations; journey date; explicit UTC offset (default `+05:30` IST); incoming train details and estimated delay; connecting train details (supporting midnight-crossing next-day departures); required transfer time; sample-data loader; reset; client-side validation (rejects missing fields, negative/decimal minutes, invalid dates, and reversed schedules); loading state; and duplicate-submit protection.
- **Risk Analysis Dashboard (`/dashboard`):** Displays journey summary (with overnight indicator), risk badge, data-source badge (`LIVE`, `SAMPLE`, `STALE`, or `UNKNOWN`), remaining buffer summary, visual layover breakdown bar, incoming/connecting train cards, stale-data warning banner, loading/error/empty states, and retry/refresh actions.
- **API & Mock Mode Separation:** Centralized Axios client (`src/services/api.js`) calling `POST /calculate-risk`, with local mock mode strictly gated behind `VITE_USE_MOCK_API=true`.
- **Responsive Navigation:** Sticky navbar with active states and collapsible mobile drawer (`Home`, `Plan Journey`, `Dashboard`).

### Backend (`backend/`)
- **Train connection risk calculation (`POST /calculate-risk`):** Strict ISO-8601 + explicit timezone parsing (rejects calendar rollovers like Feb 30 and missing offsets), non-negative finite number checks, midnight-crossing & mixed-timezone support, buffer calculation, and risk classification.
- **Health endpoint (`GET /health`):** Reports service status, environment, `dataStatus`, and timestamp.
- **Calculation history (`GET /history`):** Queries stored calculations newest-first from DynamoDB using `pk = "CALC"` and composite sort key `sk = "<createdAt>#<calculationId>"` with `limit` (`1–50`) and base64url `nextToken` cursor pagination. *(Implemented in the backend API; not yet wired to a frontend UI page.)*
- **Best-effort persistence:** `POST /calculate-risk` writes each calculation to DynamoDB and still returns the risk response if persistence fails transiently.
- **Local DynamoDB support:** `DYNAMODB_ENDPOINT` switches the AWS SDK v3 `DynamoDBClient` to DynamoDB Local when supplied via `backend/env.local.json`, while defaulting to standard IAM-based AWS SDK configuration when unset.
- **Infrastructure as Code (`backend/template.yaml`):** AWS SAM template defining HTTP API Gateway (with CORS preflight handling), three `arm64` Node.js 24 Lambda functions, least-privilege IAM policies (`PutItem` / `Query`), DynamoDB table (`PAY_PER_REQUEST`, encryption, PITR), and 14-day CloudWatch log retention.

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
            Logic["Risk Calculation & Validation (riskService.js / riskValidator.js)"]
        end
        DDB["Amazon DynamoDB (RiskCalculationsTable)"]
    end

    FE -->|"POST /calculate-risk (JSON)"| APIGW
    APIGW -->|"GET /health"| HHealth
    APIGW -->|"POST /calculate-risk"| HRisk
    APIGW -->|"GET /history"| HHistory
    HRisk -->|"Validate & compute"| Logic
    HRisk -.->|"PutItem (deployed AWS)"| DDB
    HHistory -.->|"Query (deployed AWS)"| DDB
    HRisk -->|"PutItem (DYNAMODB_ENDPOINT set)"| DDBLocal
    HHistory -->|"Query (DYNAMODB_ENDPOINT set)"| DDBLocal
```

- Solid arrows show the primary request flow (and local DynamoDB access during development via `sam local` + `env.local.json`).
- Dashed arrows show the target AWS DynamoDB integration defined in `backend/template.yaml`. **TrackSure has not been deployed to AWS cloud infrastructure**; local persistence uses **DynamoDB Local running in Docker**, not a deployed AWS DynamoDB database.

---

## Risk Calculation Logic

All timestamps are converted to UTC epoch milliseconds using their explicit timezone offset to prevent local-machine drift and handle midnight-crossing or cross-timezone connections accurately.

```text
scheduledGapMinutes = (scheduledDeparture - scheduledArrival) / 60000
bufferMinutes       = scheduledGapMinutes - estimatedDelayMinutes - transferMinutes
```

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

---

## Local Setup & Execution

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

### 3. Start the SAM Local API

`backend/env.local.json` supplies `TABLE_NAME=RiskCalculationsTable` and `DYNAMODB_ENDPOINT=http://host.docker.internal:8000` to all three Lambda functions without hardcoding local URLs into `backend/template.yaml`.

```bash
cd backend
sam validate --lint --region ap-south-1
sam build
sam local start-api --env-vars env.local.json
```

The local API listens on `http://127.0.0.1:3000`. Quick check:

```bash
curl http://127.0.0.1:3000/health
curl "http://127.0.0.1:3000/history?limit=10"
```

*(Note: On Linux Docker, pass `--add-host host.docker.internal:host-gateway` if `host.docker.internal` does not resolve. When finished, stop the container with `docker rm -f tracksure-dynamodb`.)*

### 4. Start the React Frontend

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
| `npm --prefix backend test` | **Passed** — `36/36` tests across `7` suites (`0` failed, `50.2ms`) covering `LOW`/`MEDIUM`/`HIGH`/`MISSED`, boundary values (`30/29/15/14/1/0/-1`), midnight & year rollovers, mixed timezones, invalid/missing/negative/non-finite inputs, handler HTTP contracts (`POST`, `base64`, `OPTIONS`, `405`, `GET /health`), repository pagination/error wrapping (mocked DocumentClient), and `DYNAMODB_ENDPOINT` local vs. production config |
| `npm --prefix backend run check` | **Passed** — all 10 backend source files syntax-checked |
| `sam validate --lint --region ap-south-1` | **Passed** — `backend/template.yaml` is a valid SAM template |
| `sam build` | **Passed** — built `nodejs24.x` (`arm64`) artifacts for `CalculateRiskFunction`, `HistoryFunction`, and `HealthFunction` |
| `npm run build` (frontend) | **Passed** — Vite production build succeeded (`dist/` built in `644ms`) |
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
