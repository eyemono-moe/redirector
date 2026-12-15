# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A URL redirector service built on Cloudflare Workers using Hono framework. The application is structured as a **pnpm workspace monorepo** with these packages:

- **packages/worker/**: Hono API (Cloudflare Workers)
  - Public redirect functionality (`/r/:id` → stored destination URL)
  - Admin API for managing redirects (protected by Cloudflare Access)
  - Verifies the Cloudflare Access JWT for `/admin` and `/api`

- **packages/dashboard/**: React SPA (Admin UI)
  - Dashboard for managing redirects
  - No login screen or session handling of its own (Cloudflare Access does both)
  - Built with Vite and deployed as static assets via Workers Static Assets

- **packages/qr-studio/**: QR Studio, the React UI and logic for designing QR codes
  - Used by the dashboard and the public site. It takes a URL as a prop and knows nothing about redirects or the API

- **packages/qr-site/**: Public version of QR Studio at `qr.eyemono.moe`, for any URL
  - Static files only, deployed as its own Worker. It has no code, KV, secrets or authentication; keep it that way

- **packages/qart-engine/**: QArt QR code engine (Go, compiled to WebAssembly)
  - Runs in the browser, inside a Web Worker started by the dashboard

- **packages/shared/**: Valibot schemas shared by the worker and the dashboard

## Development Commands

```bash
# Install dependencies (from root)
pnpm install

# Run all apps in development mode (parallel)
pnpm dev

# Run individual packages
pnpm dev:worker     # Worker dev server
pnpm dev:dashboard  # Dashboard dev server (Vite)
pnpm dev:site       # Public QR Studio, http://localhost:5174

# Build all packages (requires Go for packages/qart-engine)
pnpm build

# Build individual packages
pnpm build:worker
pnpm build:dashboard  # also builds the engine
pnpm build:site       # also builds the engine
pnpm build:engine     # Go -> packages/qart-engine/dist/qart.wasm

# Lint, type check (dashboard, qr-site and qr-studio), test
pnpm check
pnpm typecheck
pnpm test             # run `pnpm build` first: worker tests need dist/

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
   - `POST /api/redirects/:id` - Create redirect (validates ID format: `^[a-zA-Z0-9_-]+$`, 409 if the ID exists)
   - `PUT /api/redirects/:id` - Update redirect (404 if the ID does not exist). Omitting `memo` keeps the stored memo; an empty string removes it
   - `DELETE /api/redirects/:id` - Delete redirect

### Dashboard Package (`packages/dashboard/`)

React SPA for managing redirects:

1. **Routing** (React Router with `/admin` basename):
   - `/admin/` → Dashboard page
   - `/admin/qr/:id` → QR Studio, lazy-loaded
   - Vite `base` is `/admin/`, so JS and CSS are also behind Access

2. **Authentication**:
   - Sign out is a link to `/cdn-cgi/access/logout`
   - When the session has expired, `apiFetch` throws `SessionExpiredError` and the UI offers a page reload, which sends the user through the Access login
   - `VITE_PUBLIC_ORIGIN` (optional) overrides the origin of short URLs. QR codes for localhost or private addresses cannot be exported

3. **API Communication**:
   - Always use `apiFetch` (`src/api/client.ts`) for `/api/*` (same origin as Worker)
   - No CORS configuration needed (deployed together)

4. **Build Output**:
   - Built to `../../dist/admin`
   - Worker's `assets.directory` points to its parent, `dist`

### QArt Engine (`packages/qart-engine/`)

Generates QR codes that resemble a design **without any code errors**, by choosing the digits in the URL fragment (`https://<origin>/r/<id>#<digits>`). Never draw over the finished modules to improve the match; error correction must not be used to hide the design. The only exception is the touch-up in the preview (`lib/touch-up.ts`), where the user flips individual modules by hand; never apply it automatically.

- `engine/`: the algorithm, ported from `rsc.io/qr/qart` (which is `package main` and cannot be imported). QR encoding itself comes from `rsc.io/qr/coding`
- `cmd/wasm/`: JavaScript bindings. Keep the signature in sync with `packages/qr-studio/src/engine/qart-wasm.ts`
- `dist/` is not committed. `wasm_exec.js` must come from the same Go version as the WASM, so the build script copies it
- When adding or updating a dependency that is shipped to the browser with the engine, update `packages/qart-engine/third-party-licenses.txt`. Licenses of npm packages are collected from the bundle by `packages/qr-studio/vite/third-party-licenses.ts`, which fails the build if one is missing

### QR Studio (`packages/qr-studio/`)

The package exports TypeScript source and has no build of its own; the app that uses it bundles it with Vite. In `src/`:

- `engine/qart-adapter.ts` is the entry point for UI code. It runs the engine in a Web Worker and returns only verified results
- Every design is drawn on a fixed 57×57 canvas (`lib/design.ts`) whose center is the center of the QR code at any version. Pixels are `-1` (unspecified), `0` (white) or `1` (black); unspecified is not white
- The modules that hold the URL cannot be changed and always sit near the same corner, so `engine/generate.ts` searches rotations and positions that keep them away from the design. Prefer this over raising the version: a larger version makes the text relatively smaller
- `lib/validation.ts` and `lib/qr-codewords.ts` verify results independently of the engine. A code that decodes is not necessarily free of errors, so the Reed-Solomon syndromes are checked too. Do not share tables or logic with the engine

### QR Site (`packages/qr-site/`)

- Wraps `QrStudio` with a URL field. `src/lib/parse-url.ts` decides which URLs are accepted; URLs with a fragment are rejected because the design needs it
- The page promises that nothing is sent to a server, and the Content Security Policy in `public/_headers` enforces it. Do not add analytics, browser storage or external requests without updating the Privacy section in `src/App.tsx` and the policy
- A push to `main` deploys it in a separate job of `.github/workflows/deploy.yml`

### Key Implementation Details

- **URL Validation**: Only `http:` and `https:` protocols are accepted for destination URLs
- **ID Constraints**: Redirect IDs must match `/^[a-zA-Z0-9_-]+$/` pattern
- **KV Data Format**: The value is the plain destination URL. The optional admin memo is stored in the entry's KV metadata as `{ memo }`. `put()` without metadata erases it, so write through `saveRedirect()`
- **Memo Constraints**: At most 200 characters, because KV metadata is limited to 1024 bytes of JSON
- **Static Assets Delegation**: Only `/admin/*` is served by static assets, after authentication. Paths under it that match no file (except `/admin/assets/*`) return `index.html`, so that client-side routes can be opened directly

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
