# Redirector

URL redirector service built on Cloudflare Workers.

| Path | Access |
| --- | --- |
| `/r/:id` | Public |
| `/` | Public (redirects to `/admin/`) |
| `/admin`, `/admin/*` | Cloudflare Access |
| `/api/*` | Cloudflare Access |

[QR Studio](https://qr.eyemono.moe), in `packages/qr-site`, is a separate public site for drawing text and pixel art inside a QR code for any URL. It is static and shares only the editor with the dashboard.

## Prerequisites

- Node.js and pnpm
- Go (the version in `packages/qart-engine/go.mod`), used to build the QR code engine into WebAssembly

`aqua install` installs pnpm and Go.

## Development

```bash
pnpm install
cp packages/worker/.env.local.example packages/worker/.env.local
pnpm dev
```

Open <http://localhost:5173/admin/>. You are signed in as `dev@example.com`.

Locally, the Vite dev server stands in for Cloudflare Access (`packages/dashboard/dev-access.ts`). It signs a short-lived JWT with a key generated at startup and adds it to `/api` requests. The Worker verifies that JWT exactly as it does in production, so it has no switch that turns authentication off.

- **Sign out** makes the API return `401`, like an expired session. Opening `/admin/` signs you in again.
- The Worker itself runs on <http://localhost:8787>. Requests sent there directly carry no JWT, so `/admin` and `/api` return `403`. Use it to check `/r/:id` and unauthenticated behavior.

```bash
pnpm check   # Lint and format check
pnpm build
pnpm test    # Run after pnpm build
```

## Cloudflare Access setup

Do this in the [Cloudflare dashboard](https://dash.cloudflare.com/) under **Zero Trust**.

1. **Team domain**: if Zero Trust is not enabled yet, enable it and choose a team name. The team domain is `https://<team-name>.cloudflareaccess.com`.
2. **Login method**: in **Integrations** > **Identity providers**, check that the method the administrators will use exists (for example One-time PIN, Google or GitHub).
3. **Policy**: in **Access controls** > **Policies**, add a policy with
   - Action: **Allow**
   - Include: **Emails**, listing each administrator's email address

   Do not use **Everyone** or a **Bypass** action.
4. **Application**: in **Access controls** > **Applications**, create a **Self-hosted and private** application with
   - Two public hostnames in the *same* application, so that they share one AUD tag:
     - `q.eyemono.moe`, path `admin`
     - `q.eyemono.moe`, path `api`
   - The policy from step 3
   - A session duration (for example 24 hours)
   - Cookie settings: turn on **HttpOnly**, set **SameSite** to **Lax**, and leave **Cookie Path Attribute** off (`/admin` and `/api` share one cookie)

   A path also covers everything below it. Do not protect the whole hostname or the whole Worker: that would put `/r/*` behind the login page.
5. **AUD tag**: open the application and copy **Application Audience (AUD) Tag** from **Additional settings**.
6. **GitHub Secrets**: in the repository settings, add

   | Secret | Value |
   | --- | --- |
   | `TEAM_DOMAIN` | `https://<team-name>.cloudflareaccess.com` (no trailing slash) |
   | `POLICY_AUD` | The AUD tag from step 5 |

   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are also required for deployment.

To add or remove an administrator, edit the policy. No deployment is needed. When removing someone, also revoke their session in Zero Trust; otherwise their current token works until it expires.

### Other hostnames and preview URLs

`workers_dev` and `preview_urls` are both `false` in `packages/worker/wrangler.jsonc`, so the custom domain is the only public hostname. Keep them that way. Even if another hostname is exposed, the Worker rejects every `/admin` and `/api` request without a valid Access JWT for this application.

## Migrating from Clerk

Pushing to `main` deploys to production, so finish the Access setup **before** merging. Clerk keeps protecting the admin API until the new version is deployed.

1. Complete all the steps in [Cloudflare Access setup](#cloudflare-access-setup). From this point until the deployment, administrators sign in to Access first and then to Clerk.
2. Check that Access is active and redirects are still public:

   ```bash
   # 302 to https://<team-name>.cloudflareaccess.com/...
   curl -sI https://q.eyemono.moe/admin
   curl -sI https://q.eyemono.moe/admin/
   curl -sI https://q.eyemono.moe/api/redirects
   # 302 to the destination URL
   curl -sI https://q.eyemono.moe/r/<existing-id>
   ```

3. Merge to `main`. If `TEAM_DOMAIN` or `POLICY_AUD` is missing from GitHub Secrets, the workflow fails before deploying and the Clerk version stays live.
4. Run the `curl` checks again, then check in a browser that
   - an allowed administrator can list, create, edit and delete redirects
   - an email address outside the policy is refused
   - **Sign out**, then opening `/admin/`, asks for login again
   - after **Revoke existing tokens** on the Access application, an open dashboard shows "Sign in again" on its next request
5. Only after everything works, delete what Clerk used. Until then, reverting the merge restores the Clerk version.

   ```bash
   cd packages/worker
   pnpm exec wrangler secret delete CLERK_PUBLISHABLE_KEY
   pnpm exec wrangler secret delete CLERK_SECRET_KEY
   pnpm exec wrangler secret delete ALLOWED_EMAILS
   ```

   Also delete the GitHub Secrets of the same names (and `VITE_CLERK_PUBLISHABLE_KEY` if present), and the Clerk application.

## Deployment

GitHub Actions deploys the redirector and QR Studio in separate jobs on every push to `main`. `pnpm run deploy` deploys the redirector manually and keeps the secrets already set on the Worker. `pnpm deploy:site` deploys QR Studio.

## Architecture

- **Worker**: Hono API on Cloudflare Workers
- **Dashboard**: React SPA with UnoCSS
- **QArt engine**: Go compiled to WebAssembly, based on [rsc/qr](https://github.com/rsc/qr)
- **Validation**: Valibot (shared between frontend and backend)
- **State Management**: TanStack Query
- **Forms**: TanStack Form
- **Auth**: Cloudflare Access (administrators are managed in the Access policy)
