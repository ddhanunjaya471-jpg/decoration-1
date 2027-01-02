const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const path = require("node:path");
const { readFile } = require("node:fs/promises");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const { createApp } = require("../app");
const { seed } = require("../seed");

const USERNAME = "audit-admin";
const PASSWORD = randomBytes(24).toString("base64url");
const SESSION_SECRET = randomBytes(32).toString("base64url");
const SETUP_KEY = randomBytes(32).toString("base64url");
const PHOTO_ID = "507f1f77bcf86cd799439011";
const PAGES_ORIGIN = "https://ddhanunjaya471-jpg.github.io";

async function createHarness(t, options = {}) {
  const calls = { listPhotos: [], deletes: [], uploads: [] };
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  const store = {
    getAdmins: async () => options.noAdmins ? [] : [{ username: USERNAME, passwordHash }],
    createAdmins: async () => true,
    consumeRateLimit: async scope => ({
      count: options.rateLimitScope === scope ? options.rateLimitCount : 1,
      resetAt: Date.now() + 60_000,
    }),
    listPhotos: async args => {
      calls.listPhotos.push(args);
      return {
        photos: [{ id: PHOTO_ID, category: "birthday", title: "Test photo" }],
        page: args.page,
        limit: args.limit,
        total: 121,
        totalPages: 3,
        hasMore: args.page < 3,
      };
    },
    getImage: async () => null,
    deletePhotos: async ids => {
      calls.deletes.push([...ids]);
      return ids.length;
    },
    addPhoto: async photo => {
      calls.uploads.push(photo);
      if (options.uploadDelay) {
        await new Promise(resolve => setTimeout(resolve, options.uploadDelay));
      }
      return PHOTO_ID;
    },
    setCategory: async () => true,
  };
  const sessionStore = new session.MemoryStore();
  const originalDestroy = sessionStore.destroy.bind(sessionStore);
  sessionStore.failDestroy = false;
  sessionStore.destroy = (id, callback) => {
    if (sessionStore.failDestroy) return callback(new Error("test store failure"));
    return originalDestroy(id, callback);
  };
  const app = createApp({
    store,
    sessionStore,
    sessionSecret: SESSION_SECRET,
    setupKey: SETUP_KEY,
    adminUsername: USERNAME,
    adminPassword: options.adminPassword || PASSWORD,
    production: Boolean(options.production),
    frontendOrigin: options.frontendOrigin,
    isDatabaseReady: options.isDatabaseReady,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections?.();
  }));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    calls,
    sessionStore,
  };
}

async function login(baseUrl) {
  const response = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";", 1)[0];
}

async function uploadPhoto(baseUrl, cookie, image) {
  const form = new FormData();
  form.append("category", "birthday");
  form.append("photo", new Blob([image], { type: "image/jpeg" }), "photo.jpg");
  return fetch(`${baseUrl}/api/admin/photos`, {
    method: "POST",
    headers: { Cookie: cookie },
    body: form,
  });
}

test("first-start photo seed reads all source photos from the frontend folder", async () => {
  const added = [];
  let markedSeeded = false;
  await seed({
    isSeeded: async () => false,
    addSeedPhoto: async (key, photo) => {
      added.push({
        key,
        hasImage: Buffer.isBuffer(photo.image),
        hasThumb: Buffer.isBuffer(photo.thumb),
      });
    },
    markSeeded: async () => { markedSeeded = true; },
  });

  assert.equal(added.length, 57);
  assert.ok(added.every(photo => photo.hasImage && photo.hasThumb));
  assert.equal(markedSeeded, true);
});

test("photo API applies pagination and category filters", async t => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.baseUrl}/api/photos?page=2&limit=40&category=birthday`);
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(harness.calls.listPhotos[0], { page: 2, limit: 40, category: "birthday" });
  assert.equal(data.totalPages, 3);
  assert.equal(data.photos[0].small, `/photos/${PHOTO_ID}/thumb`);
});

test("photo API rejects invalid pagination parameters", async t => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.baseUrl}/api/photos?page=0&limit=1000`);

  assert.equal(response.status, 400);
});

test("built website assets and local fonts are served by the app", async t => {
  const harness = await createHarness(t);
  const page = await fetch(`${harness.baseUrl}/`);
  const html = await page.text();

  assert.equal(page.status, 200);
  assert.match(page.headers.get("link"), /photos\?page=1&limit=60.*as=fetch.*use-credentials/);
  assert.doesNotMatch(page.headers.get("cache-control") || "", /immutable/);
  const assetPaths = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  assert.equal(assetPaths.length, 2);
  for (const assetPath of assetPaths) {
    const asset = await fetch(`${harness.baseUrl}${assetPath}`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get("cache-control"), /immutable/);
  }
  assert.equal((await fetch(`${harness.baseUrl}/fonts/mukta-latin-400-normal.woff2`)).status, 200);
  const seedPhoto = await fetch(`${harness.baseUrl}/seed/photos/birthday.jpg`);
  assert.equal(seedPhoto.status, 200);
  assert.match(seedPhoto.headers.get("content-type"), /image\/jpeg/);
});

test("admin profile and legacy assets remain available from the admin folder", async t => {
  const harness = await createHarness(t);
  const stylesheet = await fetch(`${harness.baseUrl}/admin/admin.css`);
  const loginScript = await fetch(`${harness.baseUrl}/admin/login.js`);
  const unauthorizedProfile = await fetch(`${harness.baseUrl}/admin/profile.jpg`);

  assert.equal(stylesheet.status, 200);
  assert.equal(loginScript.status, 200);
  assert.equal(unauthorizedProfile.status, 401);

  const cookie = await login(harness.baseUrl);
  const profile = await fetch(`${harness.baseUrl}/admin/profile.jpg`, {
    headers: { Cookie: cookie },
  });
  assert.equal(profile.status, 200);
  assert.match(profile.headers.get("content-type"), /image\/jpeg/);
});

test("bulk deletion accepts every selected ID beyond the former 500-ID cap", async t => {
  const harness = await createHarness(t);
  const cookie = await login(harness.baseUrl);
  const ids = Array.from({ length: 501 }, (_, index) =>
    (index + 1).toString(16).padStart(24, "0"));
  const response = await fetch(`${harness.baseUrl}/api/admin/delete`, {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.deleted, 501);
  assert.equal(harness.calls.deletes[0].length, 501);
});

test("bulk deletion rejects malformed IDs instead of silently ignoring them", async t => {
  const harness = await createHarness(t);
  const cookie = await login(harness.baseUrl);
  const response = await fetch(`${harness.baseUrl}/api/admin/delete`, {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ids: [PHOTO_ID, "not-an-object-id"] }),
  });

  assert.equal(response.status, 400);
  assert.equal(harness.calls.deletes.length, 0);
});

test("logout returns an error when the session store cannot destroy the session", async t => {
  const harness = await createHarness(t);
  const cookie = await login(harness.baseUrl);
  harness.sessionStore.failDestroy = true;
  const response = await fetch(`${harness.baseUrl}/api/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });

  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, undefined);
});

test("successful logout invalidates the session and login cookie expires after eight hours", async t => {
  const harness = await createHarness(t);
  const loginResponse = await fetch(`${harness.baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  const cookie = loginResponse.headers.get("set-cookie").split(";", 1)[0];
  const logout = await fetch(`${harness.baseUrl}/api/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  const me = await fetch(`${harness.baseUrl}/api/me`, { headers: { Cookie: cookie } });

  assert.equal(loginResponse.status, 200);
  const expires = loginResponse.headers.get("set-cookie").match(/Expires=([^;]+)/);
  assert.ok(expires);
  assert.ok(new Date(expires[1]).getTime() > Date.now() + 7 * 60 * 60 * 1000);
  assert.ok(new Date(expires[1]).getTime() < Date.now() + 9 * 60 * 60 * 1000);
  assert.equal(logout.status, 200);
  assert.equal(me.status, 401);
});

test("production responses include security headers and HSTS on secure requests", async t => {
  const harness = await createHarness(t, { production: true });
  const response = await fetch(`${harness.baseUrl}/api/photos`, {
    headers: { "X-Forwarded-Proto": "https" },
  });
  const insecureResponse = await fetch(`${harness.baseUrl}/api/photos`);

  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
  assert.equal(insecureResponse.headers.get("strict-transport-security"), null);
});

test("GitHub Pages preflight allows credentialed API requests", async t => {
  const harness = await createHarness(t, { production: true });
  const response = await fetch(`${harness.baseUrl}/api/login`, {
    method: "OPTIONS",
    headers: {
      Origin: PAGES_ORIGIN,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type, authorization",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
  assert.match(response.headers.get("access-control-allow-headers"), /authorization/i);
});

test("database-dependent routes stay registered and return 503 before MongoDB is ready", async t => {
  const harness = await createHarness(t, { production: true, isDatabaseReady: () => false });
  const response = await fetch(`${harness.baseUrl}/api/photos`, {
    headers: { Origin: PAGES_ORIGIN },
  });
  const data = await response.json();
  const preflight = await fetch(`${harness.baseUrl}/api/photos`, {
    method: "OPTIONS",
    headers: {
      Origin: PAGES_ORIGIN,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "content-type, authorization",
    },
  });

  assert.equal(response.status, 503);
  assert.match(data.error, /Database is temporarily unavailable/);
  assert.equal(response.headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.match(preflight.headers.get("access-control-allow-headers"), /authorization/i);
});

test("production login sets a secure cross-site session cookie for GitHub Pages", async t => {
  const harness = await createHarness(t, { production: true });
  const response = await fetch(`${harness.baseUrl}/api/login`, {
    method: "POST",
    headers: {
      Origin: PAGES_ORIGIN,
      "X-Forwarded-Proto": "https",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  const cookie = response.headers.get("set-cookie");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.match(cookie, /SameSite=None/i);
  assert.match(cookie, /Secure/i);
});

test("cross-origin API requests are rejected unless their origin is allowed", async t => {
  const harness = await createHarness(t, { production: true });
  const response = await fetch(`${harness.baseUrl}/api/login`, {
    method: "POST",
    headers: {
      Origin: "https://untrusted.example",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });

  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "Origin not allowed.");
});

test("missing photo image data returns 404", async t => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.baseUrl}/photos/${PHOTO_ID}`);
  assert.equal(response.status, 404);
  assert.doesNotMatch(response.headers.get("content-type") || "", /image\/jpeg/);
});

test("authenticated upload accepts a supported project photo", async t => {
  const harness = await createHarness(t);
  const cookie = await login(harness.baseUrl);
  const image = await readFile(path.join(__dirname, "..", "..", "frontend", "seed", "photos", "birthday.jpg"));
  const response = await uploadPhoto(harness.baseUrl, cookie, image);

  assert.equal(response.status, 201);
  assert.equal(harness.calls.uploads.length, 1);
  assert.equal(harness.calls.uploads[0].category, "birthday");
  assert.ok(harness.calls.uploads[0].image.length > 0);
});

test("upload processing rejects excess concurrent work", async t => {
  const harness = await createHarness(t, { uploadDelay: 500 });
  const cookie = await login(harness.baseUrl);
  const image = await readFile(path.join(__dirname, "..", "..", "frontend", "seed", "photos", "birthday.jpg"));
  const responses = await Promise.all([
    uploadPhoto(harness.baseUrl, cookie, image),
    uploadPhoto(harness.baseUrl, cookie, image),
    uploadPhoto(harness.baseUrl, cookie, image),
  ]);
  const statuses = responses.map(response => response.status).sort();

  assert.deepEqual(statuses, [201, 201, 503]);
  assert.equal(harness.calls.uploads.length, 2);
});

test("rate limit blocks login before password verification", async t => {
  const harness = await createHarness(t, { rateLimitScope: "login", rateLimitCount: 11 });
  const response = await fetch(`${harness.baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });

  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
});

test("rate limit blocks setup and upload attempts", async t => {
  const setupHarness = await createHarness(t, {
    noAdmins: true,
    rateLimitScope: "setup",
    rateLimitCount: 6,
  });
  const setupResponse = await fetch(`${setupHarness.baseUrl}/api/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setupKey: SETUP_KEY }),
  });
  assert.equal(setupResponse.status, 429);

  const uploadHarness = await createHarness(t, {
    rateLimitScope: "photo-upload",
    rateLimitCount: 31,
  });
  const cookie = await login(uploadHarness.baseUrl);
  const image = await readFile(path.join(__dirname, "..", "..", "frontend", "seed", "photos", "birthday.jpg"));
  const uploadResponse = await uploadPhoto(uploadHarness.baseUrl, cookie, image);

  assert.equal(uploadResponse.status, 429);
  assert.equal(uploadHarness.calls.uploads.length, 0);
});

test("setup is closed after an admin exists and its response is not cacheable", async t => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.baseUrl}/api/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setupKey: "wrong-or-correct" }),
  });

  assert.equal(response.status, 409);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("first-admin setup requires its key and does not cache credentials", async t => {
  const harness = await createHarness(t, { noAdmins: true });
  const response = await fetch(`${harness.baseUrl}/api/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setupKey: SETUP_KEY }),
  });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(data.account.username, USERNAME);
  assert.deepEqual(data, { account: { username: USERNAME } });
});

test("first-admin setup rejects passwords exceeding bcrypt's UTF-8 byte limit", async t => {
  const harness = await createHarness(t, { noAdmins: true, adminPassword: "é".repeat(40) });
  const response = await fetch(`${harness.baseUrl}/api/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setupKey: SETUP_KEY }),
  });

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /72 UTF-8 bytes/);
});
