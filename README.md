# Spendy

Personal finance app for Indian UPI earners: track monthly budgets and investments side by side, log UPI spending, review financial health, and manage accounts with role-based admin analytics.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, TypeScript
- **Backend:** Express (`server.ts`), Drizzle ORM, PostgreSQL
- **Authentication:** Firebase Authentication (Google Sign-In & Email/Password)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in the required environment variables (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Available Scripts

- `npm run dev` — Start the Express + Vite development server
- `npm run build` — Build the production frontend into `dist/`
- `npm run start` — Run the production server (`node server.ts`)
- `npm run preview` — Preview the built frontend locally
- `npm run lint` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run clean` — Remove `dist/` and `server.js`

## Environment Variables

See `.env.example` for the full list of server-side configuration variables:

- `APP_URL` — Public base URL of the deployed app
- `SESSION_SECRET` — Strong secret (32+ random bytes) for signing HMAC session tokens
- `REQUIRE_SESSION_SECRET` — Set to `true` to fail fast in production if `SESSION_SECRET` is missing
- `CORS_ORIGINS` — Comma-separated allowlist of additional origins for `/api/*`
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_SSL` — PostgreSQL connection settings
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Admin credentials used only for Drizzle Kit migrations
- `AA_WEBHOOK_SECRET` — Optional secret for verifying Account Aggregator webhooks
- `GEMINI_API_KEY` — Optional key for server-side Gemini API calls

## Deployment Notes

- `.env*` files (except `.env.example`), `node_modules/`, `dist/`, `build/`, and logs are excluded via `.gitignore`.
- Configure production secrets in your hosting provider's secret manager (e.g., Google Secret Manager on Cloud Run) instead of committing them to GitHub.
- `firebase-applet-config.json` contains only public client-side Firebase web configuration.
