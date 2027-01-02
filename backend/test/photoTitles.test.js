const test = require("node:test");
const assert = require("node:assert/strict");
const { photoTitle } = require("../photoTitles");

test("moving an upload changes its automatic title", () => {
  const title = photoTitle("birthday");
  assert.equal(photoTitle("engagement", title), "Engagement decoration");
});

test("numbered photos keep their number and custom titles stay unchanged", () => {
  assert.equal(photoTitle("entrance_gate", "Birthday decoration 8"), "Entrance Gate decoration 8");
  assert.equal(photoTitle("marriage", "Rose arch"), "Rose arch");
});
