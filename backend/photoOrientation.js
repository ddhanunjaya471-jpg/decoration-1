// Reviewed uploads whose stored JPEG pixels are sideways. Portrait shape alone
// is not a reason to rotate a photo. New uploads get their own unique IDs.
const turnLeft = new Set([
  "6b38e82d9f6538ef02f43534",
  "6b38e83a9f6538ef02f43539",
  "6b38e9809f6538ef02f4354a",
  "6b38e9839f6538ef02f4354b",
  "6b38e9859f6538ef02f4354c",
  "6b38e9879f6538ef02f4354d",
  "6b38e98e9f6538ef02f4354e",
  "6b38e9969f6538ef02f43550",
  "6b38e9989f6538ef02f43551",
  "6b38e99a9f6538ef02f43552",
  "6b38e99c9f6538ef02f43553",
  "6b38ea8a9f6538ef02f43561",
  "6b38e9a89f6538ef02f43559",
  "6b38ead19f6538ef02f43562",
  "6b38e9b89f6538ef02f4355b",
  "6b38e9c39f6538ef02f4355e",
  "6b38e9cd9f6538ef02f43560",
  "6b38eae49f6538ef02f4356a",
  "6b38eae79f6538ef02f4356c",
  "6b38eaf59f6538ef02f43571",
  "6b38eaf79f6538ef02f43572",
  "6b38eafc9f6538ef02f43575",
  "6b38ec5a9f6538ef02f43579",
  "6b38ec679f6538ef02f4357a",
  "6b38ec6a9f6538ef02f4357b",
  "6b38ec749f6538ef02f4357c",
  "6b38ec779f6538ef02f4357d",
  "6b38eca99f6538ef02f4357e",
  "6b38ecae9f6538ef02f4357f",
  "6b38ecc09f6538ef02f43580",
  "6b38ecc39f6538ef02f43581",
  "6b38ecf49f6538ef02f43582",
  "6b38ecf79f6538ef02f43583",
  "6b38ecf99f6538ef02f43584",
  "6b38ecfd9f6538ef02f43585",
  "6b38ed009f6538ef02f43586",
  "6b38ed029f6538ef02f43587",
  "6b38e8999f6538ef02f43547",
]);

// JPEG APP1 with a single EXIF Orientation tag (8 = 90 degrees left).
// These uploads were encoded without metadata. Keep the compressed pixels intact.
const orientation = Buffer.from(
  "ffe100224578696600004d4d002a00000008000101120003000000010008000000000000",
  "hex",
);

function uprightPhoto(id, jpeg) {
  if (!turnLeft.has(id) || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  return Buffer.concat([jpeg.subarray(0, 2), orientation, jpeg.subarray(2)]);
}

module.exports = { uprightPhoto };
