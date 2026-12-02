import pool from "../config/database.js";

export async function getAuditLogs(projectId, {
  page = 1,
  limit = 20,
  eventType = null,
  apiKeyId = null
} = {}) {
  const offset = (page - 1) * limit;

  const values = [projectId];
  const filters = ["project_id = $1"];

  if (eventType) {
    values.push(eventType);
    filters.push(`event_type = $${values.length}`);
  }

  if (apiKeyId !== null) {
    values.push(apiKeyId);
    filters.push(
      `(actor_api_key_id = $${values.length} OR target_api_key_id = $${values.length})`
    );
  }

  const whereClause = filters.join(" AND ");

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM api_audit_logs
     WHERE ${whereClause}`,
    values
  );

  const logValues = [...values, limit, offset];

  const logsResult = await pool.query(
    `SELECT
       id,
       actor_user_id,
       actor_api_key_id,
       target_api_key_id,
       event_type,
       metadata,
       ip_address,
       user_agent,
       created_at
     FROM api_audit_logs
     WHERE ${whereClause}
     ORDER BY created_at DESC, id DESC
     LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    logValues
  );

  const total = countResult.rows[0].total;

  return {
    logs: logsResult.rows,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: offset + limit < total,
      hasPreviousPage: page > 1
    }
  };
}
