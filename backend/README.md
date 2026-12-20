# TrackSure – Serverless Backend

Node.js 24 serverless backend for **TrackSure – Smart Train Connection Assistant**, structured with AWS SAM and operated **locally** via Docker, DynamoDB Local, and AWS SAM Local.

> **Local-first workflow:** TrackSure is currently run locally without AWS cloud deployment. Do not deploy to AWS or create cloud resources unless explicitly planned and approved later.

## Architecture

```text
React (Vite :5173) ──▶ SAM Local API (:3000) ──▶ Lambda Handlers (Node.js 24, arm64)
                                                    ├── Risk / History ──▶ DynamoDB Local (Docker :8000)
                                                    └── Train / Delay / Alternatives ──▶ RailRadar API
```

## Endpoints & Lambda Functions

| Method | Route | Lambda Function | Handler | External / DB Dependency |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | `HealthFunction` | `src/handlers/health.js` | None |
| `POST` | `/calculate-risk` | `CalculateRiskFunction` | `src/handlers/calculateRisk.js` | DynamoDB (`PutItem`) |
| `GET` | `/history` | `HistoryFunction` | `src/handlers/getHistory.js` | DynamoDB (`Query`) |
| `GET` | `/train-status/{trainNumber}` | `GetTrainStatusFunction` | `src/handlers/getTrainStatus.js` | RailRadar API |
| `GET` | `/train-details/{trainNumber}` | `GetTrainDetailsFunction` | `src/handlers/getTrainDetails.js` | RailRadar API |
| `POST` | `/calculate-delay` | `CalculateDelayFunction` | `src/handlers/calculateDelay.js` | RailRadar API |
| `POST` | `/recommend-alternatives` | `RecommendAlternativesFunction` | `src/handlers/recommendAlternatives.js` | RailRadar API |

## Project Structure

```text
backend/
  events/
    calculate-risk.json              # Sample event for `sam local invoke`
  src/
    config/env.js                    # Environment configuration
    handlers/
      calculateRisk.js               # POST /calculate-risk
      calculateDelay.js              # POST /calculate-delay
      getHistory.js                  # GET /history
      getTrainStatus.js              # GET /train-status/{trainNumber}
      getTrainDetails.js             # GET /train-details/{trainNumber}
      health.js                      # GET /health
      recommendAlternatives.js       # POST /recommend-alternatives
    repositories/
      calculationRepository.js       # DynamoDB Put/Query layer (injectable for tests)
    services/
      alternativeTrainService.js     # Candidate filtering & ranking
      delayService.js                # Transfer-station matching & delay computation
      riskService.js                 # Pure connection risk logic
      trainService.js                # RailRadar HTTP client & response normalization
    validators/
      riskValidator.js               # Strict ISO-8601 + timezone & numeric validation
      trainValidator.js              # Train number, station, date & recommendation validation
    utils/
      errors.js                      # AppError & ValidationError
      logger.js                      # Structured JSON logger
      response.js                    # Consistent JSON & CORS response helpers
  tests/
    alternativeTrains.test.js
    delayCalculation.test.js
    handlers.test.js
    history.test.js
    riskCalculation.test.js
    trainData.test.js
  env.local.json                     # Tracked placeholder template (no secrets)
  .env.local.json                    # Gitignored local credentials file (create locally)
  template.yaml                      # AWS SAM template (Node.js 24, arm64)
  package.json
  .env.example
  .gitignore
  README.md
```

## API Summary

- **`POST /calculate-risk`** — Accepts `{ scheduledArrival, scheduledDeparture, estimatedDelayMinutes, transferMinutes }` (or `{ trainNumber, transferStation, journeyDate, scheduledDeparture, transferMinutes }` for auto-delay). Returns `{ bufferMinutes, riskLevel, message, dataStatus }`.
- **`POST /calculate-delay`** — Accepts `{ trainNumber, transferStation, journeyDate }`. Computes `Delay = expectedArrival - scheduledArrival` at the exact halting transfer station.
- **`POST /recommend-alternatives`** — Accepts `{ incomingTrainNumber, transferStation, destinationStation, journeyDate, expectedArrival, minimumTransferMinutes }`. Returns ranked `LOW` → `MEDIUM` → `HIGH` alternatives (excludes `MISSED`).
- **`GET /train-status/{trainNumber}?date=YYYY-MM-DD`** — Live running status from RailRadar (`LIVE`, `SCHEDULED`, or `UNAVAILABLE`).
- **`GET /train-details/{trainNumber}`** — Scheduled train details and timetable from RailRadar (`SCHEDULED`).
- **`GET /history?limit=20&nextToken=<cursor>`** — Recent calculations newest-first (`limit` `1–50`).
- **`GET /health`** — Confirms API status and environment metadata.

**Risk Thresholds** (project-defined illustrative thresholds, not official railway safety standards):

| Remaining Buffer | Risk Level |
| --- | --- |
| `>= 30` min | `LOW` |
| `15–29` min | `MEDIUM` |
| `1–14` min | `HIGH` |
| `<= 0` min | `MISSED` |

## Local Setup & Execution

### Prerequisites
- Node.js `>= 24.0.0`
- Docker Desktop
- AWS SAM CLI
- AWS CLI (used only with dummy `local` credentials to create the local DynamoDB table)

### 1. Run Automated Tests (no Docker or API key required)

```bash
cd backend
npm test
npm run check
```

### 2. Start DynamoDB Local in Docker

```bash
docker run -d \
  --name tracksure-dynamodb \
  -p 8000:8000 \
  amazon/dynamodb-local
```

Create `RiskCalculationsTable` matching `template.yaml` (partition key `pk`, sort key `sk`):

```bash
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local aws dynamodb create-table \
  --table-name RiskCalculationsTable \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1 \
  --endpoint-url http://localhost:8000
```

### 3. Configure Your RailRadar API Key Securely

Copy the tracked placeholder template to the gitignored local override file and restrict permissions:

```bash
cd backend
cp env.local.json .env.local.json
chmod 600 .env.local.json
```

Open `backend/.env.local.json` in your editor and replace `rg_YOUR_RAILRADAR_API_KEY` with your real RailRadar key in all four train-data function blocks:
- `GetTrainStatusFunction`
- `GetTrainDetailsFunction`
- `CalculateDelayFunction`
- `RecommendAlternativesFunction`

**Security rules:**
- Never commit `backend/.env.local.json` (it is ignored by `backend/.gitignore`).
- Never put real credentials in tracked `backend/env.local.json` or `template.yaml`.
- Never expose `TRAIN_API_KEY` to the frontend.

### 4. Validate, Build, and Start SAM Local API

```bash
cd backend
sam validate --lint --region ap-south-1
sam build --region ap-south-1
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

On **macOS Docker Desktop** (if SAM reports it cannot find Docker because `/var/run/docker.sock` is absent):

```bash
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock \
sam local start-api --env-vars .env.local.json --region ap-south-1 --port 3000
```

*(On Linux Docker, add `--add-host host.docker.internal:host-gateway` if `host.docker.internal` does not resolve.)*

### 5. Quick Verification with `curl`

```bash
curl http://127.0.0.1:3000/health

curl -X POST http://127.0.0.1:3000/calculate-risk \
  -H "Content-Type: application/json" \
  -d '{
    "scheduledArrival": "2026-12-20T10:00:00+05:30",
    "scheduledDeparture": "2026-12-20T11:00:00+05:30",
    "estimatedDelayMinutes": 40,
    "transferMinutes": 15
  }'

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

When finished, stop and remove DynamoDB Local:

```bash
docker rm -f tracksure-dynamodb
```

## Security Checklist

- No AWS credentials, API keys, or secrets in source code.
- `backend/.env.local.json` is gitignored and kept at mode `600`.
- `5xx` error responses mask internal details.
- Least-privilege IAM policies defined in `template.yaml` (`PutItem` only on `CalculateRiskFunction`, `Query` only on `HistoryFunction`).
- DynamoDB Local endpoint is isolated to local env overrides (`DYNAMODB_ENDPOINT: ''` in `template.yaml`).
