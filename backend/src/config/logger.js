
import pino from "pino";

const logger = pino({
  level: process.env.LOG_LEVEL || "info",

  base: {
    service: "keyflux-backend",
  },

  timestamp: pino.stdTimeFunctions.isoTime,

  redact: {
    paths: [
      "password",
      "*.password",
      "*.token",
      "*.secret",
      "*.apiKey",
      "*.api_key",
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-api-key"]',
      "apiKey",
      "api_key",
      "authorization",
      "cookie",
      "*.authorization",
      "*.cookie",

      // Protect error details from leaking sensitive information.
      "err.message",
      "err.stack",
      "*.err.message",
      "*.err.stack",
      "error.message",
      "error.stack",
      "*.error.message",
      "*.error.stack",
    ],
    censor: "[REDACTED]",
  },
});

export default logger;
