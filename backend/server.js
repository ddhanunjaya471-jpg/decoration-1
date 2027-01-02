// Start here:  npm start
const { MongoStore } = require("connect-mongo");
const express = require("express");
const session = require("express-session");
const { connect } = require("./db");
const { provisionSecondAdmin } = require("./secondAdmin");
const { seed } = require("./seed");
const { createApp } = require("./app");
const path = require("node:path");

try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* no .env file: the host gives the settings */ }

class DeferredSessionStore extends session.Store {
  setBackingStore(store) {
    this.backingStore = store;
  }

  get(sid, callback) {
    if (!this.backingStore) return callback(null, null);
    return this.backingStore.get(sid, callback);
  }

  set(sid, value, callback) {
    if (!this.backingStore) return callback(new Error("Database is temporarily unavailable."));
    return this.backingStore.set(sid, value, callback);
  }

  destroy(sid, callback) {
    if (!this.backingStore) return callback(new Error("Database is temporarily unavailable."));
    return this.backingStore.destroy(sid, callback);
  }

  touch(sid, value, callback) {
    if (!this.backingStore) return callback(null);
    return this.backingStore.touch(sid, value, callback);
  }
}

function createDeferredDatabaseStore() {
  let backingStore;
  const store = new Proxy({}, {
    get(_target, property) {
      return (...args) => {
        if (!backingStore) throw new Error("Database is temporarily unavailable.");
        const method = backingStore[property];
        return typeof method === "function" ? method.apply(backingStore, args) : method;
      };
    },
  });
  return {
    store,
    isReady: () => Boolean(backingStore),
    setBackingStore: value => { backingStore = value; },
  };
}

async function start() {
  const {
    MONGO_URI,
    SESSION_SECRET,
    SETUP_KEY,
    ADMIN_USERNAME,
    ADMIN_PASSWORD,
    FRONTEND_ORIGIN,
    NODE_ENV,
  } = process.env;
  const invalidSettings = [
    [!MONGO_URI, "MONGO_URI must be set"],
    [!SESSION_SECRET || SESSION_SECRET.length < 32, "SESSION_SECRET must be at least 32 characters"],
    [!ADMIN_USERNAME || !/^[a-z0-9_-]{3,32}$/i.test(ADMIN_USERNAME), "ADMIN_USERNAME must be 3 to 32 characters using only letters, numbers, underscores, or hyphens"],
    [!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 16, "ADMIN_PASSWORD must be at least 16 characters"],
  ].filter(([invalid]) => invalid).map(([, message]) => message);
  if (invalidSettings.length) {
    for (const message of invalidSettings) console.error(message);
    process.exit(1);
  }
  const app = express();
  app.get("/health", (_request, response) => response.json({ ok: true }));
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log("Website running on port " + port));

  const database = createDeferredDatabaseStore();
  const sessionStore = new DeferredSessionStore();
  app.use(createApp({
    store: database.store,
    sessionStore,
    sessionSecret: SESSION_SECRET,
    setupKey: SETUP_KEY,
    adminUsername: ADMIN_USERNAME,
    adminPassword: ADMIN_PASSWORD,
    secondAdminEnv: { ADMIN2_USERNAME: process.env.ADMIN2_USERNAME, ADMIN2_PASSWORD: process.env.ADMIN2_PASSWORD },
    production: NODE_ENV === "production",
    frontendOrigin: FRONTEND_ORIGIN,
    isDatabaseReady: database.isReady,
  }));

  let atlasHost = "unavailable";
  try {
    atlasHost = new URL(MONGO_URI).hostname || atlasHost;
  } catch {
    // Never log the URI when it cannot be parsed.
  }
  console.log("Atlas host:", atlasHost);
  console.log("Node version:", process.version);
  try {
    const response = await fetch("https://api.ipify.org", { signal: AbortSignal.timeout(5000) });
    const address = (await response.text()).trim();
    if (response.ok && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(address)) {
      console.log("Outbound IP:", address);
    }
  } catch {
    // Public IP diagnostics are best effort.
  }

  let store;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      store = await connect(MONGO_URI);
      break;
    } catch (error) {
      const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "<redacted MongoDB URI>");
      console.error(`MongoDB startup attempt ${attempt} of 5 failed:`, error.name, message);
      if (attempt === 5) throw error;
      await new Promise(resolve => setTimeout(resolve, 10000));
    }
  }
  const existingAdmins = await store.getAdmins();
  if (existingAdmins.length === 0) {
    if (!SETUP_KEY || SETUP_KEY.length < 32) {
      await store.client.close();
      throw new Error("SETUP_KEY must be at least 32 characters before the first admin account is created.");
    }
    if (Buffer.byteLength(ADMIN_PASSWORD, "utf8") > 72) {
      await store.client.close();
      throw new Error("ADMIN_PASSWORD must not exceed bcrypt's 72-byte limit before the first admin account is created.");
    }
  }
  await provisionSecondAdmin(store, existingAdmins, process.env);
  await seed(store);
  await store.initializePhotoOrder();
  database.setBackingStore(store);
  sessionStore.setBackingStore(MongoStore.create({ client: store.client, dbName: "anil_decoration" }));
}

start().catch(error => {
  const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "<redacted MongoDB URI>");
  console.error("Could not start:", error.name, message, error.reason?.type);
  process.exit(1);
});
