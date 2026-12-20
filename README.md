# Anil Garfoor Supplier - website with admin panel

## What each part does
- **admin/**   admin profile and retained admin assets
- **frontend/** React/Vite customer website and admin screens
- **backend/** Express API, MongoDB connection, database logic, and photo seeding
- **frontend/seed/** the single source for the saved gallery and first-start database import
- **package.json** npm workspace commands for the frontend and backend

A server is needed because a password can only be checked safely away from the customer's phone.

```
Decoration/
  admin/
  frontend/
    src/  public/  seed/  scripts/
  backend/
    server.js  app.js  db.js  seed.js  reset-admins.js  test/
  README.md  package.json  package-lock.json
  .gitignore  .github/workflows/
```

The root package manifest manages npm workspaces. GitHub Actions requires its workflow under the root `.github/workflows/` directory.

## Step 1: Create the free database (MongoDB Atlas)
1. Sign up at mongodb.com/atlas and create a **free** cluster.
2. **Database Access**: create a dedicated application user with read/write access only to `anil_decoration`. Use a unique password and URL-encode reserved characters when putting it in the connection URI.
3. **Network Access**: allow only the application's known outbound IP addresses or private network path. Do not use `0.0.0.0/0` as a permanent rule. If the hosting plan has dynamic egress, choose private connectivity or fixed egress; use a broad rule only temporarily and only after consciously accepting the exposure.
4. **Connect > Drivers**: copy the connection string and set it as `MONGODB_URI`.

## Step 2: Run it on your laptop
Install Node.js (LTS) from nodejs.org. Unzip, open the folder in VS Code, then in the terminal:

```
npm ci
npm run build
Copy-Item backend\.env.example backend\.env
# Mac/Linux: cp backend/.env.example backend/.env
```

Open `backend/.env` and set the required variables. Generate independent random values for `SESSION_SECRET` and `SETUP_KEY` with:

```
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

Use one generated value for each variable; do not reuse the example value, commit `.env`, or share secrets in chat. `SESSION_SECRET` must be at least 32 characters. Before the first admin is created, `SETUP_KEY` must also be at least 32 characters. Set `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` of at least 16 characters and no more than 72 UTF-8 bytes (the bcrypt limit).

Then:

```
npm start
```

Expected output:

```
First start: saving 57 photos in the database...
Done.
Website running on http://localhost:3000
```

## Step 3: Create the admin account
1. Open http://localhost:3000 and tap the **A** logo.
2. Set `ADMIN_USERNAME` and a strong `ADMIN_PASSWORD` in `backend/.env`.
3. Type your `SETUP_KEY`, then choose **Create admin account**.
4. The username and password are shown once on the setup page. The response is sent with `Cache-Control: no-store`; keep the setup page private and do not capture its response in logs or recordings.

## Database compatibility and startup migration

On startup, the application checks for duplicate string `seedKey` values before adding a unique partial index. It also adds a category/order index, a TTL index for rate-limit records, and initializes per-category order counters using the existing photo orders. These are additive changes; the application does not delete or rewrite photo records. The MongoDB application user needs permission to create indexes and update the settings collection.

If duplicate seed keys already exist, startup stops with an error and leaves all records unchanged. Back up the database and review duplicates before deploying; do not remove records automatically. Rolling back the application does not remove these additive indexes or counters.

The photo API now uses pages of up to 100 photos and returns `photos`, `page`, `limit`, `total`, `totalPages`, and `hasMore`. The site and admin load additional pages as needed. Bulk deletion requests are processed in bounded batches and report partial failures instead of dropping IDs.

Uploads are limited to 15 MB and 40 megapixels per photo, 30 attempts per client IP per hour, and two simultaneous image-processing tasks per server process. Login and setup attempts are limited per client IP across application instances using MongoDB-backed counters.

## GitHub Pages (static website only)

The GitHub Pages workflow builds the React site at the `/decoration-1/` project path and includes the saved gallery photos and public images. The build output is `frontend/dist`. The `npm run deploy` command publishes it to the `gh-pages` branch. Choose only one deployment method in **Settings > Pages**: **GitHub Actions**, or **Deploy from a branch** with `gh-pages` and `/(root)`. If using the branch method, disable the `Deploy GitHub Pages` workflow so the two methods do not compete.

GitHub Pages cannot run the Express API or connect to MongoDB. To connect the Pages frontend to the Render backend, add the repository Actions variable `VITE_API_URL` with the backend's HTTPS origin (for example, `https://your-service.onrender.com`, without a trailing slash). The workflow passes that public URL into the frontend build; when it is unset, the site uses the saved photos and explains that admin APIs need a backend URL. For branch deployment, set `VITE_API_URL` in the local build environment (for example, an untracked `.env.production.local`) before running `npm run deploy`.

On Render, set `FRONTEND_ORIGIN` to `https://ddhanunjaya471-jpg.github.io`. The backend allows credentialed requests only from that origin (and its own same-origin pages), and production session cookies use `SameSite=None; Secure` for cross-site requests. Do not put database credentials or other secrets in `VITE_*` variables because frontend build variables are public.

## Step 4: Put the full application online (Render, free)
1. On render.com: **New > Web Service**, pick the repository. Set **Root Directory** to the repository root so both workspaces and shared seed photos are available.
2. Build command: `npm ci && npm run build`   Start command: `npm start`
3. Add environment variables: `MONGODB_URI`, a newly generated `SESSION_SECRET` (32+ characters), `SETUP_KEY` (32+ characters until initial setup), `ADMIN_USERNAME`, `ADMIN_PASSWORD` (16+ characters and at most 72 UTF-8 bytes), `FRONTEND_ORIGIN` = `https://ddhanunjaya471-jpg.github.io`, and `NODE_ENV` = `production`.
4. Open your new address. Make a new QR code at `your-address/qr.html`.

The free plan sleeps when nobody visits, so the first open can take about a minute.
The app emits HSTS only when it receives a secure request in production. Confirm TLS termination and the forwarded-protocol header at the hosting proxy before relying on HSTS. A changed session secret signs out existing sessions; no admin or photo records are changed.

### Rotating an exposed credential

Do not paste credential values into chat. If an active Atlas password may have been exposed, create a replacement database user/password in Atlas with the same least-privilege scope, update the service's `MONGODB_URI`, verify the service starts, then revoke the old user. If `SESSION_SECRET` may have been exposed, replace it with a new random value and restart; this invalidates existing sessions only. If `SETUP_KEY` may have been exposed, replace it in the deployment environment; it cannot create another admin once an admin record exists. Do not run `reset-admins` as part of rotation.

## If something goes wrong
| Message | Meaning and fix |
|---|---|
| `Set MONGODB_URI and SESSION_SECRET` | `.env` is missing or not filled in |
| `bad auth` | Wrong database user or password in `MONGODB_URI` |
| `Server selection timed out` | Check Atlas Network Access for the app's approved outbound IP/private path |
| Forgot admin password | Do not run `reset-admins` against production; it removes admin records and sessions. Use a reviewed, backed-up recovery procedure. |
| Too many attempts | Wait for the rate-limit window to expire |

## Practice task
Upload one photo to Entrance Gate, check it on the website, then delete it.
