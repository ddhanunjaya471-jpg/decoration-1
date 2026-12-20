// Start here:  npm start
const { MongoStore } = require("connect-mongo");
const { connect } = require("./db");
const { seed } = require("./seed");
const { createApp } = require("./app");
const path = require("node:path");

try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* no .env file: the host gives the settings */ }

async function start() {
  const {
    MONGO_URI,
    SESSION_SECRET,
    SETUP_KEY,
    ADMIN_USERNAME,
    ADMIN_PASSWORD,
    FRONTEND_ORIGIN,
    NODE_ENV,
    PORT = 3000,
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
  const store = await connect(MONGO_URI);
  if ((await store.getAdmins()).length === 0) {
    if (!SETUP_KEY || SETUP_KEY.length < 32) {
      await store.client.close();
      throw new Error("SETUP_KEY must be at least 32 characters before the first admin account is created.");
    }
    if (Buffer.byteLength(ADMIN_PASSWORD, "utf8") > 72) {
      await store.client.close();
      throw new Error("ADMIN_PASSWORD must not exceed bcrypt's 72-byte limit before the first admin account is created.");
    }
  }
  await seed(store);
  await store.initializePhotoOrder();
  const app = createApp({
    store,
    sessionStore: MongoStore.create({ client: store.client, dbName: "anil_decoration" }),
    sessionSecret: SESSION_SECRET,
    setupKey: SETUP_KEY,
    adminUsername: ADMIN_USERNAME,
    adminPassword: ADMIN_PASSWORD,
    production: NODE_ENV === "production",
    frontendOrigin: FRONTEND_ORIGIN,
  });
  app.listen(PORT, () => console.log("Website running on http://localhost:" + PORT));
}

start().catch(error => {
  const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "<redacted MongoDB URI>");
  console.error("Could not start:", error.name, message, error.reason?.type);
  process.exit(1);
});
