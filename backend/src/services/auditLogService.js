
import pool from "../config/database.js";
import logger from "../config/logger.js";

export async function logAuditEvent({
  projectId,
  actorUserId = null,
  actorApiKeyId = null,
  targetApiKeyId = null,
  eventType,
  metadata = {},
  ipAddress = null,
  userAgent = null
}) {
  if (!projectId || !eventType || typeof eventType !== "string") {
    throw new TypeError("Project ID and event type are required.");
  }

  if (
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata)
  ) {
    throw new TypeError("Audit metadata must be an object.");
  }

  try {
    await pool.query(
      `INSERT INTO api_audit_logs (
         project_id,
         actor_user_id,
         actor_api_key_id,
         target_api_key_id,
         event_type,
         metadata,
         ip_address,
         user_agent
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
      [
        projectId,
        actorUserId,
        actorApiKeyId,
        targetApiKeyId,
        eventType,
        JSON.stringify(metadata),
        ipAddress,
        userAgent
      ]
    );
  } catch (error) {
    logger.error(
      {
        err: error,
        projectId,
        eventType
      },
      "Failed to write API audit event"
    );
  }
}
