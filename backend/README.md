# Fog Mode – Serverless Backend

AWS Serverless backend foundation for **Fog Mode – Smart Train Connection Assistant**, kept independent of the React + Vite frontend.

## Architecture

- **Runtime:** Node.js 20.x (ES Modules)
- **Compute:** AWS Lambda (`arm64` for lower cost and better price/performance)
- **API:** Amazon API Gateway (HTTP API — wired in Phase 3)
- **Storage:** Amazon DynamoDB (added in Phase 5)
- **IaC:** AWS SAM (`template.yaml`)
- **Logs:** Amazon CloudWatch structured JSON logs

## Structure

```text
backend/
  src/
    config/
      env.js             # Centralized environment configuration
    handlers/
      calculateRisk.js   # AWS Lambda handler shell
    services/
      riskService.js     # Pure business logic (independent of AWS)
    validators/
      riskValidator.js   # Request input validation
    utils/
      errors.js          # AppError & ValidationError classes
      logger.js          # Structured JSON CloudWatch logger
      response.js        # Consistent JSON & CORS response helpers
  template.yaml          # AWS SAM template
  package.json
  .env.example
  .gitignore
  README.md
```

## Local Setup

```bash
cd backend
cp .env.example .env
npm run check
```

No external runtime dependencies are required for Phase 1.

## Security & Secrets

- Never commit `.env` or AWS credentials.
- Use an AWS CLI profile or configured IAM credentials when deployment is explicitly approved.
