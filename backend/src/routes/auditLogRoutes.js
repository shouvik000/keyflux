import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.js";
import { apiRateLimit } from "../middleware/apiRateLimit.js";
import usageLogger from "../middleware/usageLogger.js";

import { getAuditLogs } from "../services/auditLogQueryService.js";

const router = Router();

function validateAuditQuery(req, res, next) {
  const rawPage = req.query.page ?? "1";
  const rawLimit = req.query.limit ?? "20";
  const rawEventType = req.query.eventType;
  const rawApiKeyId = req.query.apiKeyId;

  if (
    typeof rawPage !== "string" ||
    !/^[1-9]\d*$/.test(rawPage) ||
    !Number.isSafeInteger(Number(rawPage))
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAGE",
        message: "Page must be a positive integer."
      }
    });
  }

  if (
    typeof rawLimit !== "string" ||
    !/^[1-9]\d*$/.test(rawLimit) ||
    Number(rawLimit) > 100
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_LIMIT",
        message: "Limit must be between 1 and 100."
      }
    });
  }

  let eventType = null;

  if (rawEventType !== undefined) {
    if (
      typeof rawEventType !== "string" ||
      !/^[A-Z][A-Z0-9_]{0,79}$/.test(rawEventType)
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_EVENT_TYPE",
          message: "The supplied audit event type is invalid."
        }
      });
    }

    eventType = rawEventType;
  }

  let apiKeyId = null;

  if (rawApiKeyId !== undefined) {
    if (
      typeof rawApiKeyId !== "string" ||
      !/^[1-9]\d*$/.test(rawApiKeyId) ||
      !Number.isSafeInteger(Number(rawApiKeyId))
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_API_KEY_ID",
          message: "API key ID must be a positive integer."
        }
      });
    }

    apiKeyId = Number(rawApiKeyId);
  }

  req.auditFilters = {
    page: Number(rawPage),
    limit: Number(rawLimit),
    eventType,
    apiKeyId
  };

  next();
}

router.use(apiKeyAuth, usageLogger, apiRateLimit);

router.get("/", validateAuditQuery, async (req, res, next) => {
  try {
    const data = await getAuditLogs(
      req.apiKey.projectId,
      req.auditFilters
    );

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
});

export default router;
