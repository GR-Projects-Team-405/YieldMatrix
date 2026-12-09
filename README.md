# YieldMatrix

**Agricultural marketplace and bulk fulfilment platform**

YieldMatrix connects farmers, buyers, drivers and administrators through a public harvest catalogue and role-based workspaces. The platform covers produce publication, procurement, order fulfilment, dispatch, trace records, market insights and support.

[Open YieldMatrix](https://yieldmatrix-app.onrender.com/) · [Browse harvests](https://yieldmatrix-app.onrender.com/catalogue) · [Sign in](https://yieldmatrix-app.onrender.com/login) · [Source on GitHub](https://github.com/GR-Projects-Team-405/YieldMatrix)

[Workspaces](#workspaces) · [Run locally](#run-locally) · [AI and market data](#ai-and-market-data) · [Deploy to Render](#deploy-to-render) · [Security](#security)

## Preview

<details open>
<summary>Landing page in light mode</summary>

![YieldMatrix landing page in light mode, with harvest search and marketplace statistics](docs/images/readme/landing-light.webp)

</details>

<details>
<summary>Landing page in dark mode</summary>

![YieldMatrix landing page in dark mode, with harvest search and marketplace statistics](docs/images/readme/landing-dark.webp)

</details>

<details>
<summary>Administrator sign-in and AI API documentation</summary>

![YieldMatrix administrator sign-in screen with empty credential fields](docs/images/readme/admin-sign-in.webp)

![Swagger documentation for the deployed YieldMatrix AI service](docs/images/readme/ai-api-docs.webp)

</details>

Use the theme button in the header to switch modes. Your browser remembers the selection as you move between public pages, sign-in and workspaces.

### Market data and forecasting walkthrough

Start in [Admin Market Data](https://yieldmatrix-app.onrender.com/admin/market-data) to review dataset coverage and the model's mean absolute error (MAE) against the weekday baseline. Open **Demo preview** for a populated evaluation, then open **Upload CSV data** to see the validation and publication workflow.

**Admin model evaluation · Demo preview**

![Admin Market Data demo showing data freshness, overall model and baseline MAE, and error by crop](docs/images/readme/admin-model-evaluation-demo.webp)

**Farmer demand forecast · Demo preview**

Open [Farmer Market Insights](https://yieldmatrix-app.onrender.com/farmer/market-insights/forecast) with a farmer account. The demo shows how to select a crop and district, compare the seven-day projection with the weekday baseline, and identify the peak demand day.

![Farmer Market Insights showing the demo forecast for tomatoes in Kandy, including peak demand, model and baseline error, and the projection chart](docs/images/readme/farmer-demand-forecast-demo.webp)

<details>
<summary>Price and weather advice in the farmer workspace</summary>

The advisory view shows the demand projection alongside price bands and weather context. This capture uses the demo forecast and the AI service's sample market prices. The weather card identifies its source separately.

![Farmer Market Insights showing demand, price statistics, weather context and price bands by grade](docs/images/readme/farmer-price-weather-demo.webp)

</details>

<details>
<summary>Live database coverage and CSV import</summary>

The live dashboard shows the observations available at capture time. It reported insufficient history for a published forecast. The import wizard shows how an administrator uploads, validates, reviews and publishes market observations.

![Live Admin Market Data dashboard in dark mode showing stored observations, coverage and insufficient forecast history](docs/images/readme/admin-market-data-live.webp)

![Admin Market Data CSV upload wizard in light mode](docs/images/readme/admin-market-data-upload.webp)

</details>

<details>
<summary>Executed AI forecast from the running FastAPI service</summary>

The local `POST /api/ai/demand-forecast` request used 56 synthetic daily observations for Kandy and returned HTTP 200 with seven forecasts. For this controlled input, the model recorded 0.226 kg holdout MAE and the weekday baseline recorded 28 kg.

![Swagger UI showing HTTP 200 and forecast results from a real execution of the local Python service with synthetic data](docs/images/readme/ai-demand-forecast-execution.webp)

</details>

## Live links

- **Public pages** · [Home](https://yieldmatrix-app.onrender.com/) · [Harvest catalogue](https://yieldmatrix-app.onrender.com/catalogue) · [Buyer information](https://yieldmatrix-app.onrender.com/roles/buyer) · [Platform roles](https://yieldmatrix-app.onrender.com/roles)
- **Accounts** · [Sign in](https://yieldmatrix-app.onrender.com/login) · [Create an account](https://yieldmatrix-app.onrender.com/signup) · [Administrator sign-in](https://yieldmatrix-app.onrender.com/account/login) · [Password reset request](https://yieldmatrix-app.onrender.com/account/forgot-password)
- **Application status** · [Backend health](https://yieldmatrix-app.onrender.com/api/health) · [Backend and dependency readiness](https://yieldmatrix-app.onrender.com/api/ready)
- **AI service** · [Health](https://yieldmatrix-ai.onrender.com/health) · [Swagger UI](https://yieldmatrix-ai.onrender.com/docs) · [OpenAPI schema](https://yieldmatrix-ai.onrender.com/openapi.json)

The AI service exposes API routes. Use `/health` to monitor it. Live protected links require an account with the corresponding role.

## Workspaces

- **Farmer** manages farms, harvest batches, listings, buyer requests, allocations and fulfilment. [Farmer workspace](https://yieldmatrix-app.onrender.com/farmer)
- **Buyer** browses and compares supply, creates demand requests, manages orders, and reviews delivery acceptance and disputes. [Buyer workspace](https://yieldmatrix-app.onrender.com/buyer)
- **Driver** reviews assigned trips, records pickups and handovers, and reports delivery incidents. [Driver workspace](https://yieldmatrix-app.onrender.com/driver)
- **Administrator** reviews registration approvals, orders, dispatch, incidents, reference data, market datasets and forecast evaluation. [Admin workspace](https://yieldmatrix-app.onrender.com/admin)
- **Help & support** is available in each workspace sidebar. Common questions open at `/<role>/help/faq`. Users can open a ticket and see replies under **My requests**. Administrators manage tickets in the [Support inbox](https://yieldmatrix-app.onrender.com/admin/help/inbox).

Wallet activity uses simulated transactions. Trace records are available in the application. The [blockchain directory](blockchain/README.md) is reserved for future contract and anchoring work.

## Architecture and stack

In development, Vite forwards `/api` requests to Express. In the hosted setup, Express serves the built React application and the API on one HTTPS origin. The API uses PostgreSQL for shared records and calls the separate FastAPI service for AI workflows.

- **Frontend** · React 18, TypeScript, Vite, React Router, Tailwind CSS, Lucide and Axios.
- **Backend** · Node.js 24, Express, JSON Web Tokens and PostgreSQL via `pg`. Neon hosts the deployment database. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
- **AI** · Python 3.12, FastAPI, Uvicorn, Pydantic, pandas, NumPy and scikit-learn.
- **Hosting and CI** · Render runs the Node and Python services. GitHub Actions checks the frontend build, backend tests, Python route imports and schema setup against PostgreSQL. [CI workflow](.github/workflows/checks.yml) · [Render web services](https://render.com/docs/web-services)
- **Integrations** · Resend handles password resets and optional support notifications. Cloudinary is optional for configured product image uploads. UptimeRobot can monitor the public health URLs. [Resend domain verification](https://resend.com/docs/dashboard/domains/introduction)

## Run locally

Install **Git**, **Node.js 24 with npm**, and **Python 3.12**. Use a local PostgreSQL instance or a separate Neon development branch for database-backed features.

```bash
git clone --branch development https://github.com/GR-Projects-Team-405/YieldMatrix.git
cd YieldMatrix
```

### 1. Prepare PostgreSQL

For a fresh development database, apply the SQL files in this order. In Neon, open the SQL Editor for the intended branch and run one file at a time. The same sequence is exercised by the fresh-database CI job.

1. [Base schema](backend/database/schema.sql)
2. [Development fixtures](backend/database/seed.sql), optional for development. This adds sample records and demo accounts.
3. [Wallet provisioning update](backend/database/20261208_wallet_provisioning.sql)
4. [Shared operational state update](backend/database/20261208_shared_operational_state.sql)

For an existing database, confirm which updates are already applied and review the pending SQL against a backed-up copy or a staging branch. For a fresh production database, apply the schema and production updates, skip the development seed, and populate approved reference data separately.

### 2. Configure and start the backend

Open `backend/` in a terminal and copy [the example](backend/.env.example) to `.env` if that file does not already exist.

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

On macOS or Linux, use `test -f .env || cp .env.example .env` for the copy step. Add the generated value as `JWT_SECRET` and your development database connection string as `DATABASE_URL`. Leave `PORT=5000`, `SERVE_FRONTEND=false`, `FRONTEND_URL=http://localhost:5173` and `AI_SERVICE_URL=http://127.0.0.1:8000` for the setup below.

```bash
npm run dev
```

The [API health endpoint](http://localhost:5000/api/health) checks the process. [Readiness](http://localhost:5000/api/ready) also checks the configured dependencies.

### 3. Start the AI service

Open a second terminal in the repository root. On Windows PowerShell, use the virtual environment's Python executable directly.

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

On macOS or Linux, run the following from the repository root.

```bash
cd ai-service
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Check [AI health](http://127.0.0.1:8000/health) or open [local AI API docs](http://127.0.0.1:8000/docs).

### 4. Start the frontend

Open a third terminal in the repository root.

```bash
cd frontend
npm ci
npm run dev -- --strictPort
```

Open [YieldMatrix](http://localhost:5173/) or [sign in](http://localhost:5173/login). If PowerShell blocks `npm`, use `npm.cmd` for the npm commands. The Vite proxy targets port `5000`. If you change the backend port, update the proxy target in [vite.config.ts](frontend/vite.config.ts). Keep `FRONTEND_URL` aligned with the browser's origin.

### 5. Set up accounts

For a real admin account, run the following interactively from `backend/` after applying the schema.

```bash
npm run admin:create
```

Check the database hostname printed by the script before confirming. Use a unique password between 15 and 128 characters. The password prompt hides what you type. Sign in at [local admin login](http://localhost:5173/account/login). Other roles register from the public sign-up page and follow the on-screen approval workflow.

For an isolated UI demo, set `ENABLE_DEMO_LOGIN=true` in `backend/.env` and `VITE_ENABLE_DEMO_LOGIN=true` in `frontend/.env.local`, then restart both development processes. Database-backed workflows still need the development database and its relevant records. Production disables demo login.

## Configuration reference

Store backend secrets in `backend/.env` locally or in the Render service environment in production. Frontend `VITE_*` values are exposed in the browser bundle.

- **Backend runtime** · `NODE_ENV`, `PORT`, `FRONTEND_URL`, `SERVE_FRONTEND`, `DATABASE_URL` and `JWT_SECRET`. Production requires an HTTPS frontend origin, an active database and a JWT secret of at least 32 bytes.
- **Accounts** · `YM03_REGISTRATION_ENABLED` and `YM03_PROFILES_ENABLED` control registration and profile features. Leave `ENABLE_DEMO_LOGIN=false` for deployments.
- **AI** · `AI_SERVICE_URL` points to the AI service origin. `AI_FORECAST_REFRESH_ENABLED=true` enables background refresh. Administrators can also generate forecasts through Market data.
- **Password reset** · `AUTH_RESEND_API_KEY` and `AUTH_EMAIL_FROM`. Production requires a verified sending domain. The backend can fall back to the corresponding support sender settings.
- **Support email** · `SUPPORT_RESEND_API_KEY`, `SUPPORT_EMAIL_FROM` and `SUPPORT_EMAIL_TO`. The sender uses a verified domain and the recipient is the monitored support inbox. Notifications set the requester's address as Reply-To. Replies entered in the admin inbox appear in the user's **My requests** view.
- **Optional integrations** · `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `CLOUDINARY_UPLOAD_FOLDER` configure product image uploads. `LOGISTICS_SUPPORT_PHONE` sets the logistics support number.
- **Frontend** · Leave `VITE_API_URL` unset for same-origin hosting. If hosting the frontend separately, set it at build time to the public HTTPS API URL ending in `/api`, configure the backend's `FRONTEND_URL` to the frontend origin, and enable SPA fallback on the frontend host.

## AI and market data

- **Demand forecast** · The Python service uses daily demand observations to produce a seven-day forecast. It compares the model against a weekday baseline on held-out observations. Eligible series need at least 56 gap-free daily observations. The dashboard flags observations older than seven days.
- **Market price insights** · The API summarizes recent matching observations by crop, grade and district. Price ranges are advisory. The Python API can return a clearly marked sample result when using its bundled dataset.
- **Weather context** · The bundled responses are labelled sample weather. Weather is displayed separately from the demand model.

To generate a stored forecast, sign in as an administrator and open [Market data](https://yieldmatrix-app.onrender.com/admin/market-data). Upload and review a CSV, commit the validated observations, and select **Generate live forecasts**. The CSV requires the following headers.

```csv
crop,grade,district,date,demand_kg,price_per_kg,source
```

Once an eligible forecast is stored, review the model evaluation in the admin workspace and the [Farmer forecast](https://yieldmatrix-app.onrender.com/farmer/market-insights/forecast) or [Buyer forecast](https://yieldmatrix-app.onrender.com/buyer/market-insights/forecast). An AI health response confirms the service is reachable. Generating a forecast also requires suitable observations in the application database.

## Deploy to Render

Connect the GitHub repository and select `main` for the release services. In each service's settings, verify the linked branch and auto-deploy mode. [Render deployment settings](https://render.com/docs/deploys)

1. **Neon PostgreSQL.** Apply the production schema and updates identified above. Set the production connection string in the Node service. Provision the first admin from a trusted interactive terminal with that database selected.
2. **Python web service.** Set the root directory to `ai-service`. Use Python 3.12, build with `python -m pip install -r requirements.txt`, and start with `python -m uvicorn main:app --host 0.0.0.0 --port "$PORT"`. Set the health path to `/health`.
3. **Node web service.** Keep the root directory at the repository root so Express can access both packages. Use Node.js 24 and the commands below. Set `NODE_ENV=production`, `SERVE_FRONTEND=true`, `FRONTEND_URL` to the public app origin, and `AI_SERVICE_URL` to the AI service origin. Add the database, JWT and Resend settings from the configuration reference. Let Render supply `PORT`. If the build omits development dependencies, retain `--include=dev` for the frontend build.
4. **Check the release.** Open both health endpoints, check `/api/ready`, reload a nested page, and validate sign-in, password reset delivery, support notifications and configured uploads using designated test accounts. Use the main app's `/api/health` and the AI service's `/health` as monitoring targets. Use `/api/ready` to diagnose dependency failures. Confirm both `database` and `ai` report `ready`, since an unreachable AI service can yield HTTP 200 with `status: degraded`.

```bash
# Node service build command, from the repository root
npm ci --prefix backend && npm ci --prefix frontend --include=dev && npm run build --prefix frontend

# Node service start command
npm start --prefix backend
```

## Repository layout

```text
YieldMatrix/
├── frontend/
│   ├── index.html               Browser entry point
│   └── src/
│       ├── App.tsx              Public routes and role-protected workspaces
│       ├── assets/              Shared application assets
│       ├── components/          Shared UI and insights components
│       ├── context/             Authentication and theme state
│       ├── features/            Role and feature modules (YM01–YM32)
│       ├── layouts/             Workspace navigation and page layout
│       └── services/            Shared API client
├── backend/
│   ├── database/                PostgreSQL schema, fixtures and updates
│   ├── scripts/                 Interactive admin provisioning
│   ├── test/                    Backend test suites
│   └── src/
│       ├── config/              Database and production settings
│       ├── middleware/          Authentication and access checks
│       ├── modules/             Auth and feature APIs (YM01–YM32)
│       └── server.js            API entry point, readiness and SPA hosting
├── ai-service/
│   ├── main.py                  FastAPI entry point
│   ├── demand_forecast.py       Demand forecasting and baseline evaluation
│   ├── price_weather.py         Price and weather logic
│   └── requirements.txt        Python dependencies
├── blockchain/                  Placeholder for contract work
├── docs/                        Design references, SQL proposals and screenshots
│   └── images/readme/           Landing screenshots used in this guide
├── output/                      Project deliverables
└── .github/workflows/           Automated project checks
```

## Development checks

Run the frontend checks from `frontend/`.

```bash
npm run typecheck
npm run build
node --test src/features/ym09/ym09.frontend.test.mjs
```

Run `node --test` from `backend/` with an isolated test environment. The [CI workflow](.github/workflows/checks.yml) shows the environment flags it uses. From `ai-service/` with its virtual environment active, run:

```bash
python -c "from main import app; assert {'/health', '/api/ai/demand-forecast', '/api/ai/price-insights', '/api/ai/weather-context'} <= app.openapi()['paths'].keys()"
```

Branch from the latest `development` and open a pull request back into it. Coordinate shared route, schema and configuration changes with the team. When changing a workspace, test its sidebar entry, direct URL, permissions, light and dark themes, and a narrow viewport.

## Security

- Give each environment its own database, JWT secret and service credentials. Use HTTPS and keep the PostgreSQL connection certificate verification enabled.
- Use named admin accounts, remove shared test accounts from public deployments, and rotate any credential that has been shared in chat or other documentation.
- Keep secrets, connection strings, private records and production exports out of Git, build logs and screenshots.
- Review tenant and record ownership when adding an API. Retest role permissions, password reset delivery and session handling before a release.
- Report potential vulnerabilities privately to the repository maintainers. Include the affected route, observed behaviour and a request ID where available. Remove credentials and personal data from the report.
