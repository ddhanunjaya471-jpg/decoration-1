const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { randomBytes } = require("node:crypto");
const { secondAdmin, provisionSecondAdmin } = require("../secondAdmin");
const first = { username: "owner", passwordHash: "unchanged" };
const env = { ADMIN2_USERNAME: "Manager", ADMIN2_PASSWORD: randomBytes(20).toString("hex") };

test("second admin uses a hash and never replaces the first or creates a third", async () => {
  const records = [first];
  const store = { appendSecondAdmin: async account => { records.push(account); return true; } };
  assert.equal(await provisionSecondAdmin(store, records, env), true);
  assert.equal(await provisionSecondAdmin(store, records, env), false);
  assert.equal(records.length, 2);
  assert.equal(records[0].passwordHash, "unchanged");
  assert.equal(records[1].username, "manager");
  assert.equal(await bcrypt.compare(env.ADMIN2_PASSWORD, records[1].passwordHash), true);
  assert.equal(Object.hasOwn(records[1], "password"), false);
});

test("missing, duplicate or invalid second admin details cannot add an account", async () => {
  assert.equal(await secondAdmin([], env), null);
  for (const config of [{}, { ...env, ADMIN2_USERNAME: "OWNER" },
    { ...env, ADMIN2_PASSWORD: "short" }, { ...env, ADMIN2_PASSWORD: "é".repeat(40) }]) {
    assert.equal(await secondAdmin([first], config), null);
  }
});
