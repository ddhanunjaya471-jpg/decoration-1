// Everything that talks to the MongoDB database is in this file.
const { MongoClient, ObjectId, Binary } = require("mongodb");
const dns = require("node:dns");
const crypto = require("node:crypto");
const { photoTitle } = require("./photoTitles");

async function connect(url) {
  // Some Windows DNS proxies refuse SRV/TXT queries. Allow a resolver list
  // to be configured for MongoDB's mongodb+srv connection discovery.
  const configuredDnsServers = process.env.MONGODB_DNS_SERVERS
    ?.split(",")
    .map(server => server.trim())
    .filter(Boolean);
  if (configuredDnsServers && configuredDnsServers.length > 0) {
    dns.setServers(configuredDnsServers);
  }

  const client = new MongoClient(url, {
    appName: "anil-decoration-app",
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 15000,
    family: 4,
    retryWrites: true,
    socketTimeoutMS: 45000,
    maxPoolSize: 20,
  });
  try {
    await client.connect();
    await client.db("anil_decoration").command({ ping: 1 });
    console.info("MongoDB connection established.");
  } catch (error) {
    await client.close().catch(() => {});
    const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "<redacted MongoDB URI>");
    const hosts = error.reason?.servers instanceof Map
      ? [...error.reason.servers.keys()].map(address => String(address).replace(/:\d+$/, ""))
      : [];
    console.error("MongoDB connection failed:", error.name, message, hosts);
    throw new Error("MongoDB connection failed: " + error.name + ". Check Atlas connectivity, network access, and database status.", { cause: error });
  }
  const db = client.db("anil_decoration");
  const photos = db.collection("photos");
  const settings = db.collection("settings");
  const rateLimits = db.collection("rate_limits");

  try {
    const duplicateSeed = await photos.aggregate([
      { $match: { seedKey: { $type: "string" } } },
      { $group: { _id: "$seedKey", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 1 },
    ]).next();
    if (duplicateSeed) {
      throw new Error("Duplicate seedKey values exist in photos. No records were changed; reconcile these records before startup.");
    }
    await photos.createIndex(
      { seedKey: 1 },
      { unique: true, partialFilterExpression: { seedKey: { $type: "string" } }, name: "unique_seed_key" },
    );
    await photos.createIndex({ category: 1, order: -1 }, { name: "photo_category_order" });
    await rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_expiry" });
  } catch (error) {
    await client.close().catch(() => {});
    throw error;
  }

  return {
    client,

    async initializePhotoOrder() {
      for (const category of ["marriage", "birthday", "mangala", "engagement", "entrance_gate"]) {
        const [result] = await photos.aggregate([
          { $match: { category } },
          {
            $group: {
              _id: null,
              maxOrder: { $max: { $cond: [{ $isNumber: "$order" }, "$order", -1] } },
              count: { $sum: 1 },
            },
          },
        ]).toArray();
        const filter = { _id: `photo-order:${category}` };
        const nextOrder = Math.max(result?.maxOrder ?? -1, (result?.count ?? 0) - 1);
        const update = { $max: { value: nextOrder } };
        try {
          await settings.updateOne(filter, update, { upsert: true });
        } catch (error) {
          if (error.code !== 11000) throw error;
          await settings.updateOne(filter, update);
        }
      }
    },

    async consumeRateLimit(scope, identity, windowMs) {
      const bucket = Math.floor(Date.now() / windowMs);
      const key = crypto.createHash("sha256")
        .update(`${scope}\0${identity}\0${bucket}`)
        .digest("hex");
      const filter = { _id: key };
      const options = { upsert: true, returnDocument: "after" };
      let result;
      try {
        result = await rateLimits.findOneAndUpdate(
          filter,
          {
            $inc: { count: 1 },
            $setOnInsert: { expiresAt: new Date((bucket + 2) * windowMs) },
          },
          options,
        );
      } catch (error) {
        if (error.code !== 11000) throw error;
        result = await rateLimits.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: "after" });
      }
      return { count: result.count, resetAt: (bucket + 1) * windowMs };
    },

    // ---- admin credentials are kept in one document ----
    async getAdmins() {
      const doc = await settings.findOne({ _id: "admins" });
      return doc ? doc.list : [];
    },
    async createAdmins(list) {
      try {
        await settings.insertOne({ _id: "admins", list });
        return true;
      } catch (error) {
        if (error.code === 11000) return false; // already created
        throw error;
      }
    },
    async appendSecondAdmin(account) {
      // The size check and insert must happen together, even with two servers.
      const result = await settings.updateOne(
        { _id: "admins", list: { $size: 1 }, "list.username": { $ne: account.username } },
        { $push: { list: account } },
      );
      return result.modifiedCount === 1;
    },
    async removeAdmins() {
      await settings.deleteOne({ _id: "admins" });
    },

    // ---- photos ----
    async listPhotos({ page, limit, category }) {
      const filter = category ? { category } : {};
      const total = await photos.countDocuments(filter);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const currentPage = Math.min(page, totalPages);
      const pipeline = [];
      if (category) pipeline.push({ $match: filter });
      pipeline.push(
        {
          $addFields: {
            _pinnedOrder: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$featured", true] },
                    { $in: ["$category", ["entrance_gate", "engagement", "mangala"]] },
                  ],
                },
                0,
                1,
              ],
            },
            _featuredOrder: {
              $cond: [
                { $and: [{ $eq: ["$category", "birthday"] }, { $eq: ["$seedKey", "birthday-8.jpg"] }] },
                -1,
                { $cond: [{ $ne: [{ $ifNull: ["$seedKey", ""] }, ""] }, 0, 1] },
              ],
            },
            _photoOrder: { $cond: [{ $isNumber: "$order" }, "$order", 0] },
          },
        },
        { $sort: { _pinnedOrder: 1, _featuredOrder: 1, _photoOrder: 1, _id: 1 } },
        { $skip: (currentPage - 1) * limit },
        { $limit: limit },
        { $project: { _id: 1, category: 1, title: 1 } },
      );
      const rows = await photos.aggregate(pipeline, { allowDiskUse: true }).toArray();
      return {
        photos: rows.map(row => ({ id: String(row._id), category: row.category, title: photoTitle(row.category, row.title) })),
        page: currentPage,
        limit,
        total,
        totalPages,
        hasMore: currentPage < totalPages,
      };
    },
    async getImage(id, field) {
      if (!["image", "thumb"].includes(field) || !ObjectId.isValid(id)) return null;
      const row = await photos.findOne({ _id: new ObjectId(id) }, { projection: { [field]: 1 } });
      const image = row?.[field];
      if (image instanceof Binary) return image.value(true);
      if (Buffer.isBuffer(image)) return Buffer.from(image);
      return null;
    },
    async addPhoto(photo) {
      const counterId = `photo-order:${photo.category}`;
      const counter = await settings.findOneAndUpdate(
        { _id: counterId },
        { $inc: { value: 1 } },
        { returnDocument: "after" },
      );
      if (!counter || !Number.isFinite(counter.value)) {
        throw new Error(`Photo-order counter for category "${photo.category}" is not initialized.`);
      }
      const order = counter.value;
      const doc = { ...photo, order, image: new Binary(photo.image), thumb: new Binary(photo.thumb) };
      const result = await photos.insertOne(doc);
      return String(result.insertedId);
    },
    async deletePhotos(ids) {
      if (!ids.every(id => typeof id === "string" && ObjectId.isValid(id))) {
        throw new TypeError("Photo deletion requires valid ObjectId strings.");
      }
      const objectIds = ids.map(id => new ObjectId(id));
      const result = await photos.deleteMany({ _id: { $in: objectIds } });
      return result.deletedCount;
    },
    async setCategory(id, category) {
      if (!ObjectId.isValid(id)) return false;
      const _id = new ObjectId(id);
      const photo = await photos.findOne({ _id }, { projection: { title: 1 } });
      if (!photo) return false;
      const title = photoTitle(category, photo.title);
      const order = await settings.findOneAndUpdate(
        { _id: `photo-order:${category}` },
        { $inc: { value: 1 } },
        { returnDocument: "after" },
      );
      if (!order || !Number.isFinite(order.value)) {
        throw new Error(`Photo-order counter for category "${category}" is not initialized.`);
      }
      const result = await photos.updateOne(
        { _id: new ObjectId(id) },
        { $set: { category, title, order: order.value } },
      );
      return result.matchedCount === 1;
    },

    // ---- first start: import the photos the website already had ----
    async isSeeded() {
      return Boolean(await settings.findOne({ _id: "seeded" }));
    },
    async addSeedPhoto(key, photo) {
      const doc = { ...photo, image: new Binary(photo.image), thumb: new Binary(photo.thumb) };
      try {
        await photos.updateOne({ seedKey: key }, { $setOnInsert: doc }, { upsert: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        const existing = await photos.findOne({ seedKey: key }, { projection: { _id: 1 } });
        if (!existing) throw error;
      }
    },
    async markSeeded() {
      try {
        await settings.updateOne({ _id: "seeded" }, { $set: { at: new Date() } }, { upsert: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
        const seeded = await settings.findOne({ _id: "seeded" }, { projection: { _id: 1 } });
        if (!seeded) throw error;
      }
    },
  };
}

module.exports = { connect };
