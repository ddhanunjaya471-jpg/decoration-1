// Copies the website's old photos into the database. Runs only once,
// so a photo you delete later does not come back.
const fs = require("fs/promises");
const path = require("path");

async function seed(store) {
  if (await store.isSeeded()) return;
  const folder = path.join(__dirname, "..", "frontend", "seed");
  const list = JSON.parse(await fs.readFile(path.join(folder, "photos.json"), "utf8"));
  console.log("First start: saving " + list.length + " photos in the database...");
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    await store.addSeedPhoto(p.file, {
      category: p.category,
      title: p.title,
      order: i,
      image: await fs.readFile(path.join(folder, "photos", p.file)),
      thumb: await fs.readFile(path.join(folder, "photos", p.thumb)),
    });
  }
  await store.markSeeded();
  console.log("Done.");
}

module.exports = { seed };
