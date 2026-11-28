
import api from "./api";

function validateApiKey(apiKey) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("An API key is required.");
  }
}

function validateId(id, label = "ID") {
  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) {
    throw new Error(`A valid ${label} is required.`);
  }
}

function getConfig(apiKey, extra = {}) {
  validateApiKey(apiKey);

  return {
    ...extra,
    headers: {
      ...extra.headers,
      "x-api-key": apiKey.trim()
    }
  };
}

export async function getApiKeys(
  apiKey,
  { status = "all", expiringWithinDays } = {}
) {
  const response = await api.get(
    "/keys",
    getConfig(apiKey, {
      params: {
        status,
        ...(expiringWithinDays
          ? { expiringWithinDays }
          : {})
      }
    })
  );

  return response.data.data;
}

export async function createApiKey(
  apiKey,
  {
    name,
    expiresAt = null,
    rateLimitMax = 100,
    rateLimitWindowMs = 60000,
    scopes = ["*"]
  }
) {
  validateApiKey(apiKey);

  if (!name?.trim()) {
    throw new Error("API key name is required.");
  }

  const response = await api.post(
    "/keys",
    {
      name: name.trim(),
      expiresAt,
      rateLimitMax,
      rateLimitWindowMs,
      scopes
    },
    getConfig(apiKey)
  );

  return response.data.data;
}

export async function revokeApiKey(apiKey, apiKeyId) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  const response = await api.delete(
    `/keys/${apiKeyId}`,
    getConfig(apiKey)
  );

  return response.data.data;
}

export async function rotateApiKey(apiKey, apiKeyId) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  const response = await api.post(
    `/keys/${apiKeyId}/rotate`,
    {},
    getConfig(apiKey)
  );

  return response.data.data;
}

export async function getApiKeyInsights(
  apiKey,
  {
    recentWithinDays = 7,
    expiringWithinDays = 7
  } = {}
) {
  const response = await api.get(
    "/keys/insights",
    getConfig(apiKey, {
      params: {
        recentWithinDays,
        expiringWithinDays
      }
    })
  );

  return response.data.data;
}

export async function getApiKeyUsage(
  apiKey,
  apiKeyId,
  days = 7
) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  if (![7, 30, 90].includes(Number(days))) {
    throw new Error("Days must be 7, 30, or 90.");
  }

  const response = await api.get(
    `/keys/${apiKeyId}/usage`,
    getConfig(apiKey, {
      params: { days }
    })
  );

  return response.data.data;
}

export async function getApiKeyRateLimit(apiKey, apiKeyId) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  const response = await api.get(
    `/keys/${apiKeyId}/rate-limit`,
    getConfig(apiKey)
  );

  return response.data.data;
}

export async function updateApiKeyRateLimit(
  apiKey,
  apiKeyId,
  { rateLimitMax, rateLimitWindowMs }
) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  const response = await api.patch(
    `/keys/${apiKeyId}/rate-limit`,
    {
      rateLimitMax,
      rateLimitWindowMs
    },
    getConfig(apiKey)
  );

  return response.data.data.apiKey;
}

export async function updateApiKeyScopes(
  apiKey,
  apiKeyId,
  scopes
) {
  validateApiKey(apiKey);
  validateId(apiKeyId, "API key ID");

  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new Error("At least one permission scope is required.");
  }

  const response = await api.patch(
    `/keys/${apiKeyId}/scopes`,
    { scopes },
    getConfig(apiKey)
  );

  return response.data.data.apiKey;
}
