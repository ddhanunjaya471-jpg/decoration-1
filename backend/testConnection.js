const path = require("node:path");
const { MongoClient } = require("mongodb");

try {
  process.loadEnvFile(path.join(__dirname, ".env"));
} catch {
  // Render supplies environment variables directly.
}

async function testConnection() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not set.");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    console.log("Connected!");
    await client.db("anil_decoration").command({ ping: 1 });
    console.log("Ping OK");
  } finally {
    await client.close();
  }
}

testConnection().catch(error => {
  const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "<redacted MongoDB URI>");
  console.error(error.name, message);
  process.exitCode = 1;
});
