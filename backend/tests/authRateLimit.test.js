
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";

import redisClient, { connectRedis } from "../src/config/redis.js";
import { createAuthRateLimit } from "../src/middleware/authRateLimit.js";

const testPrefix = `test-${randomUUID()}`;
const testIp = "192.0.2.123";

const ipHash = createHash("sha256")
  .update(testIp)
  .digest("hex");

const redisKeys = new Set();

describe("Authentication Rate Limit Tests", () => {
  before(async () => {
    await connectRedis();
  });

  after(async () => {
    if (redisClient.isReady && redisKeys.size > 0) {
      await redisClient.del([...redisKeys]);
    }

    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  });

  it("should allow requests within the configured limit and reject excess requests", async () => {
    const originalDateNow = Date.now;
    const fixedNow = originalDateNow();

    Date.now = () => fixedNow;

    try {
      const middleware = createAuthRateLimit({
        maxRequests: 1,
        windowMs: 60000,
        keyPrefix: testPrefix
      });

      const req = { ip: testIp };

      const windowNumber = Math.floor(fixedNow / 60000);

      redisKeys.add(
        `keyflux:auth-rate-limit:${testPrefix}:${ipHash}:${windowNumber}`
      );

      function createResponse() {
        return {
          statusCode: 200,
          body: null,
          headers: {},

          set(name, value) {
            this.headers[name] = value;
            return this;
          },

          status(code) {
            this.statusCode = code;
            return this;
          },

          json(body) {
            this.body = body;
            return this;
          }
        };
      }

      let nextCalls = 0;

      const next = () => {
        nextCalls += 1;
      };

      const firstResponse = createResponse();

      await middleware(req, firstResponse, next);

      assert.equal(nextCalls, 1);
      assert.equal(firstResponse.statusCode, 200);
      assert.equal(firstResponse.headers["RateLimit-Remaining"], "0");

      const secondResponse = createResponse();

      await middleware(req, secondResponse, next);

      assert.equal(nextCalls, 1);
      assert.equal(secondResponse.statusCode, 429);

      assert.equal(
        secondResponse.body.error.code,
        "AUTH_RATE_LIMIT_EXCEEDED"
      );

      assert.ok(
        Number(secondResponse.headers["Retry-After"]) >= 1
      );
    } finally {
      Date.now = originalDateNow;
    }
  });
});



