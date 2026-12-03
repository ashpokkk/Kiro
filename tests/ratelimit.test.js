const test = require("node:test");
const assert = require("node:assert/strict");
const { createRateLimiter, envInt } = require("../server/ratelimit");

const clock = (start = 1000) => {
  let t = start;
  return { now: () => t, advance: (ms) => (t += ms) };
};

test("allows up to max requests per window, then blocks", () => {
  const c = clock();
  const rl = createRateLimiter({ max: 3, windowMs: 60000, now: c.now });
  assert.equal(rl.hit("a").allowed, true);
  assert.equal(rl.hit("a").allowed, true);
  const third = rl.hit("a");
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);
  const fourth = rl.hit("a");
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.retryAfterSec, 60);
});

test("the window resets after windowMs", () => {
  const c = clock();
  const rl = createRateLimiter({ max: 1, windowMs: 10000, now: c.now });
  rl.hit("a");
  assert.equal(rl.hit("a").allowed, false);
  c.advance(4000);
  assert.equal(rl.hit("a").retryAfterSec, 6);
  c.advance(6000);
  assert.equal(rl.hit("a").allowed, true);
});

test("keys are counted separately", () => {
  const rl = createRateLimiter({ max: 1, windowMs: 60000, now: clock().now });
  assert.equal(rl.hit("a").allowed, true);
  assert.equal(rl.hit("b").allowed, true);
  assert.equal(rl.hit("a").allowed, false);
});

test("memory stays bounded: expired and then oldest keys are dropped", () => {
  const c = clock();
  const rl = createRateLimiter({ max: 5, windowMs: 1000, maxKeys: 3, now: c.now });
  rl.hit("a");
  rl.hit("b");
  rl.hit("c");
  c.advance(2000); // a, b, c expire
  rl.hit("d");
  assert.equal(rl.size(), 1);
  rl.hit("e");
  rl.hit("f");
  rl.hit("g"); // over maxKeys, nothing expired: oldest goes
  assert.ok(rl.size() <= 3);
});

test("envInt reads positive whole numbers only", () => {
  const keep = process.env.SG_TEST_INT;
  try {
    for (const [raw, want] of [["7", 7], [" 12 ", 12], ["0", 5], ["-3", 5], ["1.5", 5], ["abc", 5], ["", 5]]) {
      process.env.SG_TEST_INT = raw;
      assert.equal(envInt("SG_TEST_INT", 5), want, JSON.stringify(raw));
    }
    delete process.env.SG_TEST_INT;
    assert.equal(envInt("SG_TEST_INT", 5), 5);
  } finally {
    if (keep === undefined) delete process.env.SG_TEST_INT;
    else process.env.SG_TEST_INT = keep;
  }
});
