
import pool from "../config/database.js";
import ValidationError from "../utils/ValidationError.js";

const MAX_ATTEMPTS = 5;
const LOCK_TIMEOUT_SECONDS = 60;

function validatePositiveId(value, fieldName) {
    if (
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1
    ) {
        throw new ValidationError(`Invalid ${fieldName}.`);
    }

    return Number(value);
}

function validateLimit(limit) {
    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new ValidationError(
            "Limit must be an integer between 1 and 100."
        );
    }

    return limit;
}

function validateOffset(offset) {
    if (
        !Number.isSafeInteger(offset) ||
        offset < 0
    ) {
        throw new ValidationError(
            "Offset must be a non-negative safe integer."
        );
    }

    return offset;
}

/**
 * Atomically claim webhook deliveries that are ready to be processed.
 *
 * FOR UPDATE SKIP LOCKED allows multiple workers to process the queue
 * without claiming the same delivery at the same time.
 *
 * Expired locks are reclaimed if a worker crashes.
 */
export async function claimWebhookDeliveries(
    workerId,
    batchSize = 10,
    projectId = null
) {
    if (!workerId || typeof workerId !== "string") {
        throw new Error("A valid worker ID is required.");
    }

    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
        throw new Error("Batch size must be between 1 and 100.");
    }

    if (projectId !== null) {
        projectId = validatePositiveId(projectId, "project ID");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await client.query(
            `
            WITH available_deliveries AS (
                SELECT id
                FROM webhook_deliveries
                WHERE status IN ('PENDING', 'FAILED')
                AND attempts < $1
                AND (
                    $4::bigint IS NULL
                    OR EXISTS (
                        SELECT 1
                        FROM webhooks AS webhook
                        WHERE webhook.id = webhook_deliveries.webhook_id
                        AND webhook.project_id = $4
                    )
                )
                AND (
                    next_retry_at IS NULL
                    OR next_retry_at <= NOW()
                )
                AND (
                    locked_at IS NULL
                    OR locked_at < NOW() - ($2 * INTERVAL '1 second')
                )
                ORDER BY created_at ASC, id ASC
                LIMIT $3
                FOR UPDATE SKIP LOCKED
            )
            UPDATE webhook_deliveries AS delivery
            SET
                locked_at = NOW(),
                locked_by = $5,
                attempts = delivery.attempts + 1,
                updated_at = NOW()
            FROM available_deliveries
            WHERE delivery.id = available_deliveries.id
            RETURNING delivery.*
            `,
            [MAX_ATTEMPTS, LOCK_TIMEOUT_SECONDS, batchSize, projectId, workerId]
        );

        if (result.rows.length === 0) {
            await client.query("COMMIT");
            return [];
        }

        const deliveryIds = result.rows.map((delivery) => delivery.id);

        const detailsResult = await client.query(
            `
            SELECT
                delivery.id AS delivery_id,
                delivery.webhook_id,
                delivery.alert_id,
                delivery.attempts,
                webhook.url,
                webhook.secret_encrypted,
                webhook.is_active,
                alert.project_id,
                alert.api_key_id,
                alert.alert_type,
                alert.usage_count,
                alert.rate_limit,
                alert.window_ms,
                alert.created_at AS alert_created_at
            FROM webhook_deliveries AS delivery
            INNER JOIN webhooks AS webhook
                ON webhook.id = delivery.webhook_id
            INNER JOIN api_alerts AS alert
                ON alert.id = delivery.alert_id
            WHERE delivery.id = ANY($1::bigint[])
                AND delivery.locked_by = $2
            ORDER BY delivery.created_at ASC, delivery.id ASC
            `,
            [deliveryIds, workerId]
        );

        await client.query("COMMIT");

        return detailsResult.rows;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Mark a delivery as successfully delivered.
 */
export async function markWebhookDeliverySuccess({
    deliveryId,
    workerId,
    responseStatus,
    responseBody
}) {
    const result = await pool.query(
        `
        UPDATE webhook_deliveries
        SET
            status = 'SUCCESS',
            response_status = $1,
            response_body = $2,
            delivered_at = NOW(),
            next_retry_at = NULL,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        WHERE id = $3
            AND locked_by = $4
        RETURNING id
        `,
        [
            responseStatus,
            String(responseBody ?? "").slice(0, 16000),
            deliveryId,
            workerId
        ]
    );

    return result.rowCount === 1;
}

/**
 * Mark a delivery as failed and schedule its next retry.
 *
 * Retry delays: 1, 2, 4, and 8 minutes.
 * No retry is scheduled after the fifth attempt.
 */
export async function markWebhookDeliveryFailed({
    deliveryId,
    workerId,
    responseStatus = null,
    responseBody = "Webhook delivery failed."
}) {
    const result = await pool.query(
        `
        UPDATE webhook_deliveries
        SET
            status = 'FAILED',
            response_status = $1,
            response_body = $2,
            next_retry_at = CASE
                WHEN attempts < $3
                THEN NOW() + (
                    LEAST(
                        60 * POWER(2, attempts - 1),
                        3600
                    ) * INTERVAL '1 second'
                )
                ELSE NULL
            END,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        WHERE id = $4
            AND locked_by = $5
        RETURNING id, attempts, next_retry_at
        `,
        [
            responseStatus,
            String(responseBody ?? "").slice(0, 16000),
            MAX_ATTEMPTS,
            deliveryId,
            workerId
        ]
    );

    return result.rows[0] ?? null;
}

/**
 * List delivery history for a webhook belonging to a project.
 */
export async function listWebhookDeliveries({
    projectId,
    webhookId,
    limit = 20,
    offset = 0
}) {
    const validProjectId = validatePositiveId(projectId, "project ID");
    const validWebhookId = validatePositiveId(webhookId, "webhook ID");
    const validLimit = validateLimit(limit);
    const validOffset = validateOffset(offset);

    // Verify that the webhook belongs to this project.
    const webhookResult = await pool.query(
        `
        SELECT id
        FROM webhooks
        WHERE id = $1
            AND project_id = $2
        `,
        [validWebhookId, validProjectId]
    );

    if (webhookResult.rowCount === 0) {
        return null;
    }

    // Retrieve delivery history.
    const result = await pool.query(
        `
        SELECT
            delivery.id,
            delivery.webhook_id,
            delivery.alert_id,
            delivery.status,
            delivery.attempts,
            delivery.response_status,
            delivery.response_body,
            delivery.next_retry_at,
            delivery.delivered_at,
            delivery.created_at,
            delivery.updated_at,
            alert.alert_type
        FROM webhook_deliveries AS delivery
        INNER JOIN webhooks AS webhook
            ON webhook.id = delivery.webhook_id
        INNER JOIN api_alerts AS alert
            ON alert.id = delivery.alert_id
        WHERE webhook.id = $1
            AND webhook.project_id = $2
        ORDER BY delivery.created_at DESC, delivery.id DESC
        LIMIT $3
        OFFSET $4
        `,
        [validWebhookId, validProjectId, validLimit, validOffset]
    );

    return result.rows;
}

/**
 * Manually retry a failed webhook delivery.
 *
 * Only FAILED deliveries belonging to the authenticated project's
 * webhook can be retried. Active worker leases are not bypassed.
 */
export async function retryWebhookDelivery({
    projectId,
    webhookId,
    deliveryId
}) {
    const validProjectId = validatePositiveId(projectId, "project ID");
    const validWebhookId = validatePositiveId(webhookId, "webhook ID");
    const validDeliveryId = validatePositiveId(deliveryId, "delivery ID");

    const result = await pool.query(
        `
        UPDATE webhook_deliveries AS delivery
        SET
            status = 'PENDING',
            next_retry_at = NULL,
            response_status = NULL,
            response_body = NULL,
            delivered_at = NULL,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        FROM webhooks AS webhook
        WHERE delivery.id = $1
            AND delivery.webhook_id = webhook.id
            AND webhook.id = $2
            AND webhook.project_id = $3
            AND delivery.status = 'FAILED'
            AND delivery.locked_at IS NULL
            AND delivery.attempts < $4
        RETURNING
            delivery.id,
            delivery.webhook_id,
            delivery.status,
            delivery.attempts,
            delivery.next_retry_at,
            delivery.updated_at
        `,
        [validDeliveryId, validWebhookId, validProjectId, MAX_ATTEMPTS]
    );

    if (result.rowCount === 1) {
        return {
            success: true,
            delivery: result.rows[0]
        };
    }

    // Distinguish a missing or unauthorized delivery from a non-retryable one.
    const existingResult = await pool.query(
        `
        SELECT
            delivery.id,
            delivery.status,
            delivery.attempts,
            delivery.locked_at
        FROM webhook_deliveries AS delivery
        INNER JOIN webhooks AS webhook
            ON webhook.id = delivery.webhook_id
        WHERE delivery.id = $1
            AND webhook.id = $2
            AND webhook.project_id = $3
        `,
        [validDeliveryId, validWebhookId, validProjectId]
    );

    if (existingResult.rowCount === 0) {
        return null;
    }

    return {
        success: false,
        delivery: existingResult.rows[0]
    };
}

export { MAX_ATTEMPTS, LOCK_TIMEOUT_SECONDS };
