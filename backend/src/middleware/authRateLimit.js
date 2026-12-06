
import { createHash } from "node:crypto";
import redisClient from "../config/redis.js";
import logger from "../config/logger.js";

const RATE_LIMIT_SCRIPT = `
  local count = redis.call("INCR", KEYS[1])

  if count == 1 then
    redis.call("PEXPIRE", KEYS[1], ARGV[1])
  end

  local ttl = redis.call("PTTL", KEYS[1])

  return { count, ttl }
`;

export function createAuthRateLimit({
  maxRequests,
  windowMs,
  keyPrefix
}) {
  if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) {
    throw new TypeError("maxRequests must be a positive integer.");
  }

  if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError("windowMs must be a positive integer.");
  }

  if (
    typeof keyPrefix !== "string" ||
    !/^[a-z0-9:-]+$/i.test(keyPrefix)
  ) {
    throw new TypeError("A valid rate-limit key prefix is required.");
  }

  return async function authRateLimit(req, res, next) {
    try {
      if (!redisClient.isReady) {
        return res.status(503).json({
          success: false,
          error: {
            code: "AUTH_RATE_LIMITER_UNAVAILABLE",
            message: "Authentication is temporarily unavailable."
          }
        });
      }

      const clientIp = req.ip;

      if (typeof clientIp !== "string" || !clientIp) {
        throw new Error("Unable to determine client IP address.");
      }

      const ipHash = createHash("sha256")
        .update(clientIp)
        .digest("hex");

      const windowNumber = Math.floor(Date.now() / windowMs);
      const windowEnd = (windowNumber + 1) * windowMs;
      const windowTtlMs = Math.max(1, windowEnd - Date.now());

      const redisKey =
        `keyflux:auth-rate-limit:${keyPrefix}:${ipHash}:${windowNumber}`;

      const result = await redisClient.eval(RATE_LIMIT_SCRIPT, {
        keys: [redisKey],
        arguments: [String(windowTtlMs)]
      });

      if (
        !Array.isArray(result) ||
        result.length !== 2 ||
        !Number.isSafeInteger(Number(result[0])) ||
        Number(result[0]) < 1 ||
        !Number.isFinite(Number(result[1])) ||
        Number(result[1]) < 0
      ) {
        throw new Error("Invalid Redis rate-limit response.");
      }

      const requestCount = Number(result[0]);
      const ttlMs = Number(result[1]);

      const remaining = Math.max(0, maxRequests - requestCount);

      res.set("RateLimit-Limit", String(maxRequests));
      res.set("RateLimit-Remaining", String(remaining));

      if (requestCount > maxRequests) {
        const retryAfter = Math.max(1, Math.ceil(ttlMs / 1000));

        res.set("Retry-After", String(retryAfter));

        return res.status(429).json({
          success: false,
          error: {
            code: "AUTH_RATE_LIMIT_EXCEEDED",
            message: "Too many authentication attempts. Please try again later."
          },
          retryAfter
        });
      }

      return next();
    } catch (error) {
      logger.error(
        {
          err: error,
          method: req.method,
          path: req.path
        },
        "Authentication rate limiting failed"
      );

      return res.status(503).json({
        success: false,
        error: {
          code: "AUTH_RATE_LIMITER_UNAVAILABLE",
          message: "Authentication is temporarily unavailable."
        }
      });
    }
  };
}

export const loginRateLimit = createAuthRateLimit({
  maxRequests: 5,
  windowMs: 15 * 60 * 1000,
  keyPrefix: "login"
});

export const registrationRateLimit = createAuthRateLimit({
  maxRequests: 5,
  windowMs: 60 * 60 * 1000,
  keyPrefix: "registration"
});
