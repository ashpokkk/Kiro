const test = require("node:test");
const assert = require("node:assert/strict");
const regions = require("../public/regions");
const emergency = require("../server/emergency");

test("default region is Rescue 1122, Punjab, with a tel: link", () => {
  assert.equal(regions.current().number, "1122");
  assert.equal(regions.telHref(), "tel:1122");
  assert.equal(regions.callLabel(), "Call Rescue 1122 (1122)");
  assert.equal(regions.contactText(), "Rescue 1122, Punjab, Pakistan");
});

test("the browser default matches the server default wording", () => {
  assert.equal(regions.contactText(), emergency.emergencyContact());
});

test("unknown regions are refused and never change the number", () => {
  assert.equal(regions.set("nowhere"), false);
  assert.equal(regions.current().number, "1122");
});
