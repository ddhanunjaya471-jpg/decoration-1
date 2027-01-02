// The web server: all pages and API routes.
const express = require("express");
const { uprightPhoto } = require("./photoOrientation");
const session = require("express-session");
const multer = require("multer");
const sharp = require("sharp");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");

const { secondAdmin } = require("./secondAdmin");
const { CATEGORIES, photoTitle } = require("./photoTitles");
const DEFAULT_FRONTEND_ORIGIN = "https://ddhanunjaya471-jpg.github.io";

// used when a username is wrong, so both mistakes take the same time
const FAKE_HASH = bcrypt.hashSync("not-a-real-password", 12);

function sameText(a, b) {
  const hash = text => crypto.createHash("sha256").update(String(text)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

function createApp({
  store,
  sessionStore,
  sessionSecret,
  setupKey,
  adminUsername,
  adminPassword,
  secondAdminEnv = {},
  production,
  frontendOrigin = DEFAULT_FRONTEND_ORIGIN,
  isDatabaseReady = () => true,
}) {
  const app = express();
  const frontendRoot = path.join(__dirname, "..", "frontend");
  const frontendBuild = path.join(frontendRoot, "dist");
  const frontendPublic = path.join(frontendRoot, "public");
  const adminFile = name => path.join(__dirname, "..", "admin", name);
  const photoPageSize = 60;
  const maxPhotoPageSize = 100;
  let activeUploads = 0;
  const allowedOrigins = new Set([
    DEFAULT_FRONTEND_ORIGIN,
    frontendOrigin,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ].filter(Boolean));

  app.disable("x-powered-by");
  if (production) app.set("trust proxy", 1); // needed on Render for secure cookies
  app.use((req, res, next) => {
    const origin = req.get("Origin");
    const sameOrigin = `${req.protocol}://${req.get("host")}`;
    if (origin && origin !== sameOrigin && !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: "Origin not allowed." });
    }
    if (origin) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Access-Control-Allow-Credentials", "true");
      res.vary("Origin");
    }
    if (req.method === "OPTIONS") {
      if (!origin) return res.sendStatus(403);
      res.set("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      return res.sendStatus(204);
    }
    next();
  });
  app.use((req, res, next) => {
    if (isDatabaseReady()) return next();
    const databasePath = req.path === "/api" || req.path.startsWith("/api/")
      || req.path === "/photos" || req.path.startsWith("/photos/")
      || ["/admin", "/admin/", "/admin/setup", "/admin/dashboard", "/admin/profile.jpg"].includes(req.path);
    if (databasePath) {
      return res.status(503).json({ error: "Database is temporarily unavailable. Please try again shortly." });
    }
    next();
  });
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Frame-Options", "DENY");
    res.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (production) {
      res.set(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; upgrade-insecure-requests",
      );
      if (req.secure) res.set("Strict-Transport-Security", "max-age=31536000");
    }
    next();
  });
  app.use(express.json({ limit: "100kb" }));
  app.use(session({
    name: "admin.sid",
    secret: sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: production ? "none" : "strict", secure: production, maxAge: 8 * 60 * 60 * 1000 },
  }));

  // ---------- customer website ----------
  app.get("/qr.html", (req, res) => res.sendFile(path.join(frontendBuild, "index.html")));
  // Only Vite's content-hashed files can safely skip revalidation across releases.
  app.use("/assets", express.static(path.join(frontendBuild, "assets"), {
    immutable: true, maxAge: "1y", index: false,
  }));
  app.use("/images", express.static(path.join(frontendPublic, "images"), {
    maxAge: "1h", index: false,
  }));
  app.get("/", (_req, res, next) => {
    // Match the gallery fetch's URL and credentials so the browser can reuse it.
    res.set("Link", "</api/photos?page=1&limit=60>; rel=preload; as=fetch; crossorigin=use-credentials");
    next();
  });
  app.use(express.static(frontendBuild));
  app.use(express.static(frontendPublic));
  app.use("/seed/photos", express.static(path.join(frontendRoot, "seed", "photos"), { index: false }));

  app.get("/api/photos", async (req, res) => {
    const pageValue = req.query.page === undefined ? "1" : String(req.query.page);
    const limitValue = req.query.limit === undefined ? String(photoPageSize) : String(req.query.limit);
    if (!/^[1-9]\d{0,7}$/.test(pageValue) || !/^[1-9]\d{0,2}$/.test(limitValue)) {
      return res.status(400).json({ error: "Page and limit must be positive integers." });
    }
    const page = Number(pageValue);
    const limit = Number(limitValue);
    if (!Number.isSafeInteger(page) || limit > maxPhotoPageSize) {
      return res.status(400).json({ error: `Page must be valid and limit cannot exceed ${maxPhotoPageSize}.` });
    }
    const category = req.query.category === undefined ? undefined : String(req.query.category);
    if (category !== undefined && !Object.hasOwn(CATEGORIES, category)) {
      return res.status(400).json({ error: "Choose a valid category." });
    }
    const result = await store.listPhotos({ page, limit, category });
    res.set("Cache-Control", "no-store");
    res.json({
      ...result,
      photos: result.photos.map(photo => ({
        ...photo,
        file: "/photos/" + photo.id,
        small: "/photos/" + photo.id + "/thumb",
      })),
    });
  });

  async function sendImage(req, res, field) {
    const image = await store.getImage(req.params.id, field);
    if (!image) return res.status(404).send("Photo not found");
    res.set("Cache-Control", field === "thumb" ? "private, max-age=60" : "private, no-cache, must-revalidate");
    res.type("image/jpeg").send(uprightPhoto(req.params.id, image));
  }
  app.get("/photos/:id", (req, res) => sendImage(req, res, "image"));
  app.get("/photos/:id/thumb", (req, res) => sendImage(req, res, "thumb"));

  // ---------- admin pages ----------
  const loggedIn = req => Boolean(req.session.admin);
  function needLogin(req, res, next) {
    if (loggedIn(req)) return next();
    res.status(401).json({ error: "Please log in again." });
  }

  app.use("/admin", (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  app.get("/admin", async (req, res) => {
    if (loggedIn(req)) return res.redirect("/admin/dashboard");
    const admins = await store.getAdmins();
    if (admins.length === 0) return res.redirect("/admin/setup");
    res.sendFile(path.join(frontendBuild, "index.html"));
  });
  app.get("/admin/setup", async (req, res) => {
    const admins = await store.getAdmins();
    if (admins.length > 0) return res.redirect("/admin");
    res.sendFile(path.join(frontendBuild, "index.html"));
  });
  app.get("/admin/dashboard", (req, res) => {
    if (!loggedIn(req)) return res.redirect("/admin");
    res.sendFile(path.join(frontendBuild, "index.html"));
  });
  app.get("/admin/profile.jpg", needLogin, (req, res) => res.sendFile(adminFile("profile.jpg")));
  for (const name of ["admin.css", "setup.js", "login.js", "dashboard.js"]) {
    app.get("/admin/" + name, (req, res) => res.sendFile(adminFile(name)));
  }

  // ---------- create the configured admin account (works only once) ----------
  function rateLimit(scope, limit, windowMs) {
    return async (req, res, next) => {
      try {
        const identity = req.ip || req.socket.remoteAddress || "unknown";
        const result = await store.consumeRateLimit(scope, identity, windowMs);
        const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
        res.set("RateLimit-Limit", String(limit));
        res.set("RateLimit-Remaining", String(Math.max(0, limit - result.count)));
        res.set("RateLimit-Reset", String(retryAfter));
        if (result.count > limit) {
          res.set("Retry-After", String(retryAfter));
          return res.status(429).json({ error: "Too many requests. Wait before trying again." });
        }
        next();
      } catch (error) {
        next(error);
      }
    };
  }

  app.post("/api/setup", rateLimit("setup", 5, 15 * 60 * 1000), async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.set("Pragma", "no-cache");
    if ((await store.getAdmins()).length > 0) {
      return res.status(409).json({ error: "An admin account was already created." });
    }
    if (!setupKey || setupKey.length < 32 || !sameText(req.body?.setupKey || "", setupKey)) {
      return res.status(403).json({ error: "Setup key is wrong." });
    }
    const username = String(adminUsername || "").trim().toLowerCase();
    const password = String(adminPassword || "");
    if (!/^[a-z0-9_-]{3,32}$/.test(username) || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(503).json({ error: "Set ADMIN_USERNAME and an ADMIN_PASSWORD of 16 to 72 UTF-8 bytes in .env first." });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const admins = [{ username, passwordHash }];
    const extra = await secondAdmin(admins, secondAdminEnv);
    if (extra) admins.push(extra);
    if (!(await store.createAdmins(admins))) {
      return res.status(409).json({ error: "An admin account was already created." });
    }
    res.json({ account: { username } });
  });

  // ---------- login and logout ----------
  app.post("/api/login", rateLimit("login", 10, 15 * 60 * 1000), async (req, res) => {
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (username.length > 128 || password.length > 1024) {
      return res.status(400).json({ error: "Username or password is too long." });
    }
    const admin = (await store.getAdmins()).find(a => a.username === username);
    const ok = await bcrypt.compare(password, admin ? admin.passwordHash : FAKE_HASH);
    if (!admin || !ok) return res.status(401).json({ error: "Wrong username or password." });
    req.session.regenerate(error => {
      if (error) return res.status(500).json({ error: "Could not log in. Try again." });
      req.session.admin = admin.username;
      res.json({ ok: true });
    });
  });

  app.post("/api/logout", (req, res) => {
    req.session.destroy(error => {
      if (error) {
        console.error("Session destruction failed:", error.code || error.name || "Error");
        return res.status(503).json({ error: "Could not end the session. Please try again." });
      }
      res.clearCookie("admin.sid");
      res.json({ ok: true });
    });
  });

  app.get("/api/me", needLogin, (req, res) => res.json({ username: req.session.admin }));

  // ---------- upload, move and delete photos (logged-in admins only) ----------
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
  function acquireUploadSlot(req, res, next) {
    if (activeUploads >= 2) {
      res.set("Retry-After", "5");
      return res.status(503).json({ error: "Photo processing is busy. Please retry shortly." });
    }
    activeUploads += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeUploads -= 1;
    };
    req.releaseUploadSlot = release;
    req.once("aborted", release);
    next();
  }

  app.post(
    "/api/admin/photos",
    needLogin,
    rateLimit("photo-upload", 30, 60 * 60 * 1000),
    acquireUploadSlot,
    upload.single("photo"),
    async (req, res) => {
    try {
      const category = String(req.body?.category || "");
      if (!Object.hasOwn(CATEGORIES, category)) return res.status(400).json({ error: "Choose a category." });
      if (!req.file) return res.status(400).json({ error: "Choose a photo." });
      let image, thumb;
      try {
        const source = sharp(req.file.buffer, { limitInputPixels: 40_000_000 });
        const { format, width, height } = await source.metadata();
        if (!["jpeg", "png", "webp"].includes(format)) {
          return res.status(400).json({ error: "This file is not a JPG, PNG or WEBP photo." });
        }
        if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width * height > 40_000_000) {
          return res.status(413).json({ error: "Photo dimensions exceed the 40-megapixel processing limit." });
        }
        image = await source.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
        thumb = await sharp(image).resize(900, 900, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 78 }).toBuffer();
      } catch {
        return res.status(400).json({ error: "This file is not a JPG, PNG or WEBP photo." });
      }
      const id = await store.addPhoto({
        category, image, thumb,
        title: photoTitle(category),
      });
      res.status(201).json({ id });
    } finally {
      req.releaseUploadSlot?.();
    }
    },
  );

  app.patch("/api/admin/photos/:id", needLogin, async (req, res) => {
    const category = String(req.body?.category || "");
    if (!Object.hasOwn(CATEGORIES, category)) return res.status(400).json({ error: "Choose a category." });
    if (!(await store.setCategory(req.params.id, category))) return res.status(404).json({ error: "Photo not found." });
    res.json({ ok: true });
  });

  app.post("/api/admin/delete", needLogin, async (req, res) => {
    if (!Array.isArray(req.body?.ids) || req.body.ids.length === 0) {
      return res.status(400).json({ error: "Choose at least one photo to delete." });
    }
    if (!req.body.ids.every(id => typeof id === "string" && /^[a-f\d]{24}$/i.test(id))) {
      return res.status(400).json({ error: "One or more photo IDs are invalid." });
    }
    const ids = [...new Set(req.body.ids)];
    res.json({ deleted: await store.deletePhotos(ids) });
  });

  // ---------- errors ----------
  app.use((error, req, res, next) => {
    req.releaseUploadSlot?.();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Photo is bigger than 15 MB." });
    if (error instanceof multer.MulterError) return res.status(400).json({ error: "The uploaded photo request is invalid." });
    if (error.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large." });
    console.error("Request failed:", error.name || "Error", error.code || "no-code");
    // MongoDB 7 exposes several error classes beyond server selection/network
    // failures (for example topology-closed and pool-cleared errors). Treat all
    // driver errors as temporary database outages so the gallery can use its
    // saved-photo fallback and clients receive an actionable 503.
    if (/^Mongo/.test(error.name || "")
        || ["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR"].includes(error.code)) {
      return res.status(503).json({ error: "Database is temporarily unavailable. Please try again shortly." });
    }
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}

module.exports = { createApp, CATEGORIES };




