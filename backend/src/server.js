import "./config/env.js";
import app from "./app.js";
import pool from "./config/database.js";
import redisClient, { connectRedis } from "./config/redis.js";
import logger from "./config/logger.js";

const PORT = Number(process.env.PORT) || 5000;
const SHUTDOWN_TIMEOUT = 10000;

let server;
let isShuttingDown = false;

async function startServer() {
  try {
    await pool.query("SELECT 1");
    logger.info("PostgreSQL connected successfully.");

    await connectRedis();
    await redisClient.ping();
    logger.info("Redis connected successfully.");

    server = app.listen(PORT, "0.0.0.0", () => {
      logger.info({ port: PORT }, "KeyFlux API running");
      logger.info("Health check endpoint available");
      logger.info("Integration check endpoint available");
    });
  } catch (error) {
    logger.fatal({ err: error }, "Failed to start KeyFlux API");

    await pool.end().catch((cleanupError) => {
      logger.error({ err: cleanupError }, "PostgreSQL cleanup failed");
    });

    if (redisClient.isOpen) {
      await redisClient.quit().catch((cleanupError) => {
        logger.error({ err: cleanupError }, "Redis cleanup failed");
      });
    }

    process.exitCode = 1;
  }
}

async function shutdown(signal) {
  if (isShuttingDown) {
    logger.warn("Shutdown already in progress.");
    return;
  }

  isShuttingDown = true;

  logger.info({ signal }, "Shutting down KeyFlux API");

  const forceExitTimer = setTimeout(() => {
    logger.fatal("Graceful shutdown timed out. Forcing process exit.");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT);

  forceExitTimer.unref();

  let shutdownFailed = false;

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }
  } catch (error) {
    shutdownFailed = true;
    logger.error({ err: error }, "HTTP server shutdown failed");
  }

  try {
    await pool.end();
  } catch (error) {
    shutdownFailed = true;
    logger.error({ err: error }, "PostgreSQL shutdown failed");
  }

  try {
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  } catch (error) {
    shutdownFailed = true;
    logger.error({ err: error }, "Redis shutdown failed");
  }

  clearTimeout(forceExitTimer);

  if (shutdownFailed) {
    logger.error("KeyFlux API stopped with cleanup errors.");
    process.exitCode = 1;
  } else {
    logger.info("KeyFlux API stopped successfully.");
  }
}

process.on("SIGINT", () => {
  shutdown("SIGINT").catch((error) => {
    logger.error({ err: error }, "Shutdown failed");
    process.exitCode = 1;
  });
});

process.on("SIGTERM", () => {
  shutdown("SIGTERM").catch((error) => {
    logger.error({ err: error }, "Shutdown failed");
    process.exitCode = 1;
  });
});

startServer();