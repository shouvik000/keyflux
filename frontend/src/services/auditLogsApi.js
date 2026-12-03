import api from "./api";

function validateApiKey(apiKey) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("An API key is required to load audit logs.");
  }
}

export async function getAuditLogs(
  apiKey,
  {
    page = 1,
    limit = 20,
    eventType,
    apiKeyId
  } = {}
) {
  validateApiKey(apiKey);

  if (!Number.isSafeInteger(Number(page)) || Number(page) < 1) {
    throw new Error("Page must be a positive integer.");
  }

  if (
    !Number.isSafeInteger(Number(limit)) ||
    Number(limit) < 1 ||
    Number(limit) > 100
  ) {
    throw new Error("Limit must be between 1 and 100.");
  }

  const params = {
    page,
    limit
  };

  if (eventType) {
    params.eventType = eventType;
  }

  if (apiKeyId !== undefined && apiKeyId !== null && apiKeyId !== "") {
    if (
      !Number.isSafeInteger(Number(apiKeyId)) ||
      Number(apiKeyId) < 1
    ) {
      throw new Error("A valid API key ID is required.");
    }

    params.apiKeyId = apiKeyId;
  }

  const response = await api.get("/audit-logs", {
    headers: {
      "x-api-key": apiKey.trim()
    },
    params
  });

  return response.data.data;
}
