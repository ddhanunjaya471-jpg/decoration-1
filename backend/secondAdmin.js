const bcrypt = require("bcryptjs");

// Optional one-time provisioning. Never change a saved account on restart.
async function secondAdmin(existing, env) {
  if (existing.length !== 1) return null;
  const username = (env.ADMIN2_USERNAME || "").trim().toLowerCase();
  const password = env.ADMIN2_PASSWORD || "";
  if (!username && !password) return null;
  if (!/^[a-z0-9_-]{3,32}$/.test(username) || username === existing[0].username.toLowerCase()
      || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    console.warn("Second admin skipped. Check ADMIN2_USERNAME and ADMIN2_PASSWORD.");
    return null;
  }
  return { username, passwordHash: await bcrypt.hash(password, 12) };
}

async function provisionSecondAdmin(store, existing, env) {
  const account = await secondAdmin(existing, env);
  if (!account) return false;
  return store.appendSecondAdmin(account);
}

module.exports = { secondAdmin, provisionSecondAdmin };
