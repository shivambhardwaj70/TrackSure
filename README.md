# Fog Mode – Smart Train Connection Assistant (Frontend)

React + Vite frontend for **Fog Mode**, a hackathon project that helps train travelers evaluate connection risk during winter fog delays.

## Tech Stack

- React 18 + Vite 6
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router DOM v7
- Axios
- Lucide React

## Getting Started

```bash
npm install
cp .env.example .env
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Environment & API Configuration

Configure `.env` (never commit `.env` to Git):

```env
# AWS API Gateway base URL (no trailing slash)
VITE_API_BASE_URL=https://your-api-gateway-url

# Set to "true" only for local frontend development without a backend
VITE_USE_MOCK_API=false
```

- **Backend endpoint:** `POST /calculate-risk`
- **Request:**
  ```json
  {
    "scheduledArrival": "2026-12-20T10:00:00+05:30",
    "scheduledDeparture": "2026-12-20T11:00:00+05:30",
    "estimatedDelayMinutes": 40,
    "transferMinutes": 15
  }
  ```
- **Expected response:**
  ```json
  {
    "bufferMinutes": 5,
    "riskLevel": "HIGH",
    "message": "Only 5 minutes remain after transfer time.",
    "dataStatus": "SAMPLE"
  }
  ```

When `VITE_USE_MOCK_API=false`, the backend is the single source of truth for risk calculations and data status (`LIVE`, `SAMPLE`, `STALE`, or `UNKNOWN`).

## Risk Thresholds

| Remaining Buffer | Risk Level |
| --- | --- |
| `>= 30` min | `LOW` |
| `15–29` min | `MEDIUM` |
| `1–14` min | `HIGH` |
| `<= 0` min | `MISSED` |

## Project Structure

```text
src/
  assets/
  components/
    common/        # Button, Card, Input
    layout/        # Navbar, Footer, Layout
    journey/       # JourneyForm
    dashboard/     # RiskBadge, RiskCard, BufferCard, TrainCard, JourneySummary, DataSourceBadge
  pages/           # HomePage, PlannerPage, DashboardPage, NotFoundPage
  services/        # api.js (Axios + calculateRisk)
  hooks/           # JourneyContext
  utils/           # time.js, validation.js, risk.js
  data/            # mockJourney.js
```

## Notes

- All arrival and departure timestamps include an explicit UTC offset (default `+05:30` IST) to handle overnight, midnight-crossing connections accurately.
- Never hardcode AWS credentials in frontend code.
