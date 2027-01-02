const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { uprightPhoto } = require("../photoOrientation");

test("reviewed JPEGs display upright without changing pixel data", async () => {
  const jpeg = await sharp({ create: { width: 40, height: 90, channels: 3, background: "red" } }).jpeg().toBuffer();
  const output = uprightPhoto("6b38e9859f6538ef02f4354c", jpeg);
  assert.equal((await sharp(output).metadata()).orientation, 8);
  const { info } = await sharp(output).rotate().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [90, 40]);
  assert.ok(output.subarray(38).equals(jpeg.subarray(2)));
  assert.equal(uprightPhoto("000000000000000000000000", jpeg), jpeg);
});
