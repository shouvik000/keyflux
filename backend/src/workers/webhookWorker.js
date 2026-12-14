
import "../config/env.js";

import { randomUUID } from "node:crypto";

import pool from "../config/database.js";
import logger from "../config/logger.js";

import {
    MAX_ATTEMPTS,
    claimWebhookDeliveries,
    markWebhookDeliverySuccess,
    markWebhookDeliveryFailed
} from "../services/webhookDeliveryService.js";
import {
    decryptWebhookSecret,
    signWebhookPayload
} from "../services/webhookCrypto.js";

import {
    sendWebhookRequest
} from "../services/webhookHttpClient.js";

const WORKER_ID = `webhook-worker-${randomUUID()}`;
const BATCH_SIZE = 10;
const POLL_INTERVAL_MS = 1000;

let isShuttingDown = false;

function sleep(milliseconds) {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

/**
 * Mark a delivery as permanently failed.
 *
 * Used when a webhook has been deactivated after its delivery
 * was added to the queue. Such deliveries should not be retried.
 */
async function markWebhookDeliveryInactive(deliveryId) {
    await pool.query(
        `
        UPDATE webhook_deliveries
        SET
            status = 'FAILED',
            attempts = $3,
            response_status = NULL,
            response_body = 'Webhook is inactive.',
            next_retry_at = NULL,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        WHERE id = $1
            AND locked_by = $2
        `,
        [deliveryId, WORKER_ID, MAX_ATTEMPTS]
    );
}

/**
 * Process one claimed webhook delivery.
 */
async function processDelivery(delivery) {
    const {
        delivery_id: deliveryId,
        alert_id: alertId,
        url,
        secret_encrypted: encryptedSecret,
        is_active: isActive
    } = delivery;

    try {
        if (!isActive) {
            await markWebhookDeliveryInactive(deliveryId);

            logger.info(
                {
                    workerId: WORKER_ID,
                    deliveryId
                },
                "Webhook delivery skipped because webhook is inactive"
            );

            return;
        }

        // Decrypt the webhook's signing secret.
        const secret = decryptWebhookSecret(encryptedSecret);

        // Construct the event payload.
        const payloadObject = {
            id: alertId,
            event: delivery.alert_type,
            created_at: delivery.alert_created_at,
            data: {
                project_id: delivery.project_id,
                api_key_id: delivery.api_key_id,
                usage_count: delivery.usage_count,
                rate_limit: delivery.rate_limit,
                window_ms: delivery.window_ms
            }
        };

        // Serialize exactly once so signing and sending use identical bytes.
        const payload = JSON.stringify(payloadObject);

        const signature = signWebhookPayload(secret, payload);

        // Send using the secure HTTP client.
        const response = await sendWebhookRequest({
            url,
            payload,
            signature
        });

        const isSuccessful =
            response.statusCode >= 200 &&
            response.statusCode < 300;

        if (isSuccessful) {
            const updated = await markWebhookDeliverySuccess({
                deliveryId,
                workerId: WORKER_ID,
                responseStatus: response.statusCode,
                responseBody: response.body
            });

            if (updated) {
                logger.info(
                    {
                        workerId: WORKER_ID,
                        deliveryId,
                        statusCode: response.statusCode
                    },
                    "Webhook delivery succeeded"
                );
            }

            return;
        }

        const failed = await markWebhookDeliveryFailed({
            deliveryId,
            workerId: WORKER_ID,
            responseStatus: response.statusCode,
            responseBody: response.body || `HTTP ${response.statusCode}`
        });

        if (failed) {
            logger.warn(
                {
                    workerId: WORKER_ID,
                    deliveryId,
                    statusCode: response.statusCode,
                    attempts: failed.attempts,
                    maxAttempts: MAX_ATTEMPTS
                },
                "Webhook delivery failed"
            );
        }
    } catch (error) {
        try {
            const failed = await markWebhookDeliveryFailed({
                deliveryId,
                workerId: WORKER_ID,
                responseStatus: null,
                responseBody:
                    error.message || "Webhook delivery request failed."
            });

            if (failed) {
                logger.error(
                    {
                        err: error,
                        workerId: WORKER_ID,
                        deliveryId,
                        attempts: failed.attempts,
                        maxAttempts: MAX_ATTEMPTS
                    },
                    "Webhook delivery processing failed"
                );
            }
        } catch (updateError) {
            logger.error(
                {
                    err: updateError,
                    originalErrorName: error.name,
                    workerId: WORKER_ID,
                    deliveryId
                },
                "Failed to record webhook delivery failure"
            );
        }
    }
}

/**
 * Claim and process one batch of deliveries.
 */
async function processBatch() {
    const deliveries = await claimWebhookDeliveries(
        WORKER_ID,
        BATCH_SIZE
    );

    await Promise.all(
        deliveries.map((delivery) => processDelivery(delivery))
    );

    return deliveries.length;
}

/**
 * Main polling loop.
 */
async function startWorker() {
    logger.info(
        {
            workerId: WORKER_ID,
            batchSize: BATCH_SIZE,
            pollIntervalMs: POLL_INTERVAL_MS
        },
        "Webhook delivery worker started"
    );

    while (!isShuttingDown) {
        try {
            const processedCount = await processBatch();

            if (processedCount === 0) {
                await sleep(POLL_INTERVAL_MS);
            }
        } catch (error) {
            logger.error(
                {
                    err: error,
                    workerId: WORKER_ID
                },
                "Webhook delivery worker encountered an error"
            );

            await sleep(POLL_INTERVAL_MS);
        }
    }

    logger.info(
        { workerId: WORKER_ID },
        "Webhook delivery worker shutting down"
    );

    await pool.end();
}

function shutdown(signal) {
    if (isShuttingDown) {
        return;
    }

    logger.info(
        {
            workerId: WORKER_ID,
            signal
        },
        "Webhook worker received shutdown signal"
    );

    isShuttingDown = true;
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startWorker().catch(async (error) => {
    logger.fatal(
        {
            err: error,
            workerId: WORKER_ID
        },
        "Webhook worker encountered a fatal error"
    );

    await pool.end();

    process.exitCode = 1;
});
