// Forgot the passwords?  npm run reset-admins
// Then open /admin/setup again to create the configured admin account.
const { connect } = require("./db");
const path = require("node:path");
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch {}

connect(process.env.MONGODB_URI).then(async store => {
  await store.removeAdmins();
  await store.client.db("anil_decoration").collection("sessions").deleteMany({});
  console.log("Old admin accounts removed. Open /admin/setup to create new ones.");
  await store.client.close();
});
