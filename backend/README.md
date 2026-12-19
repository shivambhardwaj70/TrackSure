# Fog Mode – Serverless Backend

AWS Serverless backend for **Fog Mode – Smart Train Connection Assistant**, deployed independently from the React + Vite frontend.

## Architecture

```text
React (Vite) ──▶ API Gateway (HTTP API) ──▶ AWS Lambda (Node.js 20, arm64) ──▶ DynamoDB (PAY_PER_REQUEST)
                                                   │
                                                   └──▶ CloudWatch Logs (14-day retention)
```

- **Endpoints**
  - `GET /health` — Confirms API status and environment metadata.
  - `POST /calculate-risk` — Validates input, computes remaining buffer and risk level, and persists history best-effort to DynamoDB.
  - `GET /history?limit=20&nextToken=...` — Queries recent calculations newest-first (limit `1–50`) with cursor pagination.

## Project Structure

```text
backend/
  events/
    calculate-risk.json         # Sample event for `sam local invoke`
  src/
    config/env.js               # Environment configuration
    handlers/
      calculateRisk.js          # POST /calculate-risk Lambda handler
      getHistory.js             # GET /history Lambda handler
      health.js                 # GET /health Lambda handler
    repositories/
      calculationRepository.js  # DynamoDB Put/Query layer (injectable for tests)
    services/
      riskService.js            # Pure connection risk logic
    validators/
      riskValidator.js          # Strict ISO-8601 + timezone & numeric validation
    utils/
      errors.js                 # AppError & ValidationError
      logger.js                 # Structured JSON CloudWatch logger
      response.js               # Consistent JSON & CORS response helpers
  tests/
    riskCalculation.test.js     # Calculation & validation unit tests
    handlers.test.js            # HTTP contract tests for handlers
    history.test.js             # DynamoDB repository & history handler tests
  template.yaml                 # AWS SAM template
  package.json
  .env.example
  .gitignore
  README.md
```

## API Contract

### `POST /calculate-risk`

Matches the existing frontend service (`src/services/api.js`) verbatim.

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

**Risk Thresholds** (project-defined illustrative thresholds, not official railway safety standards):

| Remaining Buffer | Risk Level |
| --- | --- |
| `>= 30` min | `LOW` |
| `15–29` min | `MEDIUM` |
| `1–14` min | `HIGH` |
| `<= 0` min | `MISSED` |

**Error Format (`4xx`/`5xx`):**
```json
{
  "error": "VALIDATION_ERROR",
  "message": "estimatedDelayMinutes cannot be negative.",
  "details": { "field": "estimatedDelayMinutes" }
}
```

### `GET /health`

```json
{
  "status": "ok",
  "service": "fog-mode-backend",
  "environment": "production",
  "dataStatus": "SAMPLE",
  "timestamp": "2026-12-20T05:00:00.000Z"
}
```

### `GET /history?limit=20&nextToken=<cursor>`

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

## Local Testing

### 1. Run automated unit & contract tests (no AWS or Docker required)

```bash
cd backend
npm test
npm run check
```

### 2. Test locally with DynamoDB Local (Docker) and AWS SAM CLI

Prerequisites: Docker Desktop, AWS SAM CLI, and AWS CLI (configured with dummy local keys only for local commands).

Start DynamoDB Local in Docker (`tracksure-dynamodb`):

```bash
docker run -d \
  --name tracksure-dynamodb \
  -p 8000:8000 \
  amazon/dynamodb-local
```

Create the local `RiskCalculationsTable` matching `template.yaml` (partition key `pk`, sort key `sk`):

```bash
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local aws dynamodb create-table \
  --table-name RiskCalculationsTable \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1 \
  --endpoint-url http://localhost:8000
```

Validate, build, and start the local API using `env.local.json` (injects `TABLE_NAME=RiskCalculationsTable` and `DYNAMODB_ENDPOINT=http://host.docker.internal:8000` into Lambda containers without hardcoding local URLs into `template.yaml`):

```bash
cd backend
sam validate --lint --region ap-south-1
sam build
sam local invoke CalculateRiskFunction --event events/calculate-risk.json --env-vars env.local.json
sam local start-api --env-vars env.local.json
```

In another terminal, test all three routes with `curl`:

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
```

When finished, stop and remove the local container:

```bash
docker rm -f tracksure-dynamodb
```

*(In production, `DYNAMODB_ENDPOINT` remains empty so Lambda functions use their IAM execution role and AWS DynamoDB automatically. On Linux Docker, add `--add-host host.docker.internal:host-gateway` if `host.docker.internal` does not resolve.)*

## AWS Deployment Preparation (Do Not Run Until Approved)

Prerequisites:
- AWS CLI configured with a named profile (`aws configure --profile fog-mode`) — never hardcode or commit AWS access keys.
- AWS SAM CLI installed.

Validate, build, and deploy:

```bash
cd backend
sam validate
sam build
sam deploy --guided \
  --profile fog-mode \
  --stack-name fog-mode-backend \
  --parameter-overrides AllowedOrigin=https://your-frontend-origin DataStatus=SAMPLE
```

For local frontend development against the deployed API, set:

```env
# Root .env (frontend)
VITE_API_BASE_URL=<ApiBaseUrl from SAM Outputs>
VITE_USE_MOCK_API=false
```

To tear down all AWS resources later:

```bash
sam delete --stack-name fog-mode-backend --profile fog-mode
```

## Cost Overview

All services use serverless / on-demand pricing with low idle cost:
- **AWS Lambda (`arm64`, 256 MB):** Free tier covers 1M requests & 400,000 GB-seconds/month.
- **API Gateway HTTP API:** ~$1.00 per million requests (significantly cheaper than REST API).
- **DynamoDB (`PAY_PER_REQUEST`):** Free tier includes 25 GB storage and on-demand usage charges only per read/write request.
- **DynamoDB PITR (`PointInTimeRecoveryEnabled: true`):** Small additional storage charge (~$0.20/GB-month). Set to `false` in `template.yaml` if you want minimal hackathon cost.
- **CloudWatch Logs:** 14-day retention prevents unbounded log storage charges.

## Security Checklist

- No AWS credentials or secrets in source code.
- Least-privilege IAM: `CalculateRiskFunction` allows only `dynamodb:PutItem`; `HistoryFunction` allows only `dynamodb:Query` on `RiskCalculationsTable.Arn`.
- CORS restricted to `AllowedOrigin`.
- `5xx` error responses mask internal details.
- DynamoDB encryption at rest enabled (`SSESpecification.SSEEnabled: true`).
