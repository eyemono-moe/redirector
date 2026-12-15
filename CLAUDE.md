# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A URL redirector service built on Cloudflare Workers using Hono framework. The application is structured as a **pnpm workspace monorepo** with two packages:

- **packages/worker/**: Hono API (Cloudflare Workers)
  - Public redirect functionality (`/r/:id` → stored destination URL)
  - Admin API for managing redirects (protected by Cloudflare Access)
  - Verifies the Cloudflare Access JWT for `/admin` and `/api`

- **packages/dashboard/**: React SPA (Admin UI)
  - Dashboard for managing redirects
  - No login screen or session handling of its own (Cloudflare Access does both)
  - Built with Vite and deployed as static assets via Workers Static Assets

## Development Commands

```bash
# Install dependencies (from root)
pnpm install

# Run both packages in development mode (parallel)
pnpm dev

# Run individual packages
pnpm dev:worker     # Worker dev server
pnpm dev:dashboard  # Dashboard dev server (Vite)

# Build all packages
pnpm build

# Build individual packages
pnpm build:worker
pnpm build:dashboard

# Deploy to Cloudflare Workers (builds and deploys)
pnpm deploy

# Generate TypeScript types for Cloudflare bindings
cd packages/worker && pnpm cf-typegen
```

## Architecture

### Tech Stack

- **Monorepo**: pnpm workspace
- **Backend Runtime**: Cloudflare Workers
- **Backend Framework**: Hono
- **Frontend**: React + Vite
- **Build Tool**: Vite
- **Authentication**: Cloudflare Access (JWT verified in the Worker with `jose`)
- **Storage**: Cloudflare KV (Workers KV namespace binding)
- **Static Assets**: Cloudflare Workers Static Assets

### Monorepo Structure

```
redirector/
├── packages/
│   ├── worker/          # Hono API (Cloudflare Workers)
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   └── access.ts    # Cloudflare Access JWT verification
│   │   ├── wrangler.jsonc
│   │   └── package.json
│   └── dashboard/       # React SPA
│       ├── src/
│       │   ├── main.tsx
│       │   ├── App.tsx
│       │   └── pages/
│       ├── dev-access.ts    # Local stand-in for Cloudflare Access (dev server only)
│       ├── index.html
│       └── package.json
├── dist/admin/          # Dashboard build output (worker assets directory is dist/)
├── pnpm-workspace.yaml
└── package.json
```

### Worker Package (`packages/worker/`)

The worker logic is in `packages/worker/src/index.ts`. It defines a Hono app with:

1. **Bindings** (environment variables/resources):
   - `REDIRECTS`: KV namespace for storing redirect mappings
   - `TEAM_DOMAIN`: Cloudflare Access team domain, the JWT issuer (`https://<team-name>.cloudflareaccess.com`)
   - `POLICY_AUD`: AUD tag of the Access application, the JWT audience
   - `ASSETS`: Fetcher binding for static assets (Dashboard build output)

2. **Routes**:
   - `/` → redirects to `/admin/` (public)
   - `/r/:id` → redirect lookup in KV (public)
   - `/api/*` → admin API (`requireAccess`)
   - `/admin`, `/admin/*` → dashboard static assets (`requireAccess`)
   - Anything else → 404. Never add a catch-all that serves `ASSETS` without `requireAccess`.

3. **Workers Static Assets Configuration** (`packages/worker/wrangler.jsonc`):
   - `assets.directory`: `../../dist` (the dashboard is built into `dist/admin`)
   - `assets.run_worker_first`: `true` - the Worker authenticates requests before any asset is served

4. **Authentication Flow**:
   - Cloudflare Access protects `/admin` and `/api` on the custom domain. Allowed emails are managed in the Access policy, not in this repository.
   - `requireAccess` (`src/access.ts`) verifies the `Cf-Access-Jwt-Assertion` header: signature (team JWKS), issuer, audience, expiration. It fails closed if `TEAM_DOMAIN` or `POLICY_AUD` is missing.
   - `ctx.access` cannot be used: Cloudflare does not pass it to Workers with Static Assets.
   - Never trust other `Cf-Access-*` headers such as `Cf-Access-Authenticated-User-Email`; they are not signed.
   - Keep `workers_dev` and `preview_urls` set to `false`.

5. **Admin API Endpoints** (all require authentication):
   - `GET /api/me` - Email address of the signed-in user
   - `GET /api/redirects` - List all redirects
   - `POST /api/redirects/:id` - Create redirect (validates ID format: `^[a-zA-Z0-9_-]+$`)
   - `PUT /api/redirects/:id` - Update redirect
   - `DELETE /api/redirects/:id` - Delete redirect

### Dashboard Package (`packages/dashboard/`)

React SPA for managing redirects:

1. **Routing** (React Router with `/admin` basename):
   - `/admin/` → Dashboard page
   - Vite `base` is `/admin/`, so JS and CSS are also behind Access

2. **Authentication**:
   - Sign out is a link to `/cdn-cgi/access/logout`
   - When the session has expired, `apiFetch` throws `SessionExpiredError` and the UI offers a page reload, which sends the user through the Access login

3. **API Communication**:
   - Always use `apiFetch` (`src/api/client.ts`) for `/api/*` (same origin as Worker)
   - No CORS configuration needed (deployed together)

4. **Build Output**:
   - Built to `../../dist/admin`
   - Worker's `assets.directory` points to its parent, `dist`

### Key Implementation Details

- **URL Validation**: Only `http:` and `https:` protocols are accepted for destination URLs
- **ID Constraints**: Redirect IDs must match `/^[a-zA-Z0-9_-]+$/` pattern
- **Static Assets Delegation**: Only `/admin/*` is served by static assets, after authentication

### Cloudflare Workers Configuration

- Entry point: `packages/worker/src/index.ts`
- Compatibility date: `2025-08-03`
- Configuration file: `packages/worker/wrangler.jsonc`

### Environment Variables Management

#### Required Environment Variables

The Worker requires `TEAM_DOMAIN` and `POLICY_AUD` (see Bindings above). They are declared in `secrets.required` in `wrangler.jsonc`, so `pnpm cf-typegen` generates the same types with or without `.env.local`. The dashboard needs no environment variables.

#### Local Development Setup

```bash
cp packages/worker/.env.local.example packages/worker/.env.local
pnpm dev  # Open http://localhost:5173/admin/
```

`packages/dashboard/dev-access.ts` stands in for Cloudflare Access: it publishes a JWKS and adds a signed JWT to `/api` requests on the Vite dev server. Its issuer and audience must match `.env.local`. The Worker has no authentication bypass, so do not add one for local development or tests; sign a real JWT instead (see `packages/worker/test/accessToken.ts`).

**Note**: `.env.local` is gitignored and should never be committed.

#### Production Deployment (GitHub Actions)

`.github/workflows/deploy.yml` deploys on every push to `main` and sets these **GitHub Secrets** on the Worker as secrets:

- `TEAM_DOMAIN`
- `POLICY_AUD`

It also uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The workflow fails before deploying if `TEAM_DOMAIN` or `POLICY_AUD` is empty.

See `README.md` for the Cloudflare Zero Trust setup and the steps for migrating from Clerk.
