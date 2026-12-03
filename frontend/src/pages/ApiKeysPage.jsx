
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  Ban,
  RotateCw,
  Settings,
  Activity,
  Clock,
  Copy,
  Check,
  X,
  Eye,
  EyeOff
} from "lucide-react";

import {
  getApiKeys,
  createApiKey,
  revokeApiKey,
  rotateApiKey,
  getApiKeyInsights,
  getApiKeyUsage,
  getApiKeyRateLimit,
  updateApiKeyRateLimit,
  updateApiKeyScopes
} from "../services/apiKeysApi";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from "recharts";


const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";

const buttonClass =
  "rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60";

function formatDate(value) {
  if (!value) return "Never";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getKeyStatus(key) {
  if (key.revoked_at) return "Revoked";

  if (
    key.expires_at &&
    new Date(key.expires_at).getTime() <= Date.now()
  ) {
    return "Expired";
  }

  return "Active";
}

function getActivityStatus(key) {
  const status = getKeyStatus(key);

  if (status === "Revoked" || status === "Expired") {
    return status;
  }

  if (!key.last_used_at) {
    return "Unused";
  }

  const lastUsed = new Date(key.last_used_at).getTime();

  if (Number.isNaN(lastUsed)) {
    return "Unknown";
  }

  const sevenDays = 7 * 24 * 60 * 60 * 1000;

  return Date.now() - lastUsed <= sevenDays
    ? "Recently used"
    : "Inactive";
}


function StatusBadge({ status }) {
  const styles = {
    Active: "bg-emerald-50 text-emerald-700",
    Revoked: "bg-red-50 text-red-700",
    Expired: "bg-amber-50 text-amber-700"
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
        styles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status}
    </span>
  );
}

function ActivityBadge({ status }) {
  const styles = {
    "Recently used": "bg-emerald-50 text-emerald-700",
    Unused: "bg-slate-100 text-slate-600",
    Inactive: "bg-amber-50 text-amber-700",
    Expired: "bg-amber-50 text-amber-700",
    Revoked: "bg-red-50 text-red-700",
    Unknown: "bg-slate-100 text-slate-600"
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
        styles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status}
    </span>
  );
}
function MetricCard({ label, value, description, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <Icon size={18} className="text-slate-400" />
      </div>

      <p className="mt-3 text-3xl font-semibold text-slate-900">
        {value}
      </p>

      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export default function ApiKeysPage({
  project,
  user,
  onBack,
  onLogout
}) {
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [connected, setConnected] = useState(false);

  const [keys, setKeys] = useState([]);
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [modal, setModal] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);
  const [saving, setSaving] = useState(false);

  const [keyName, setKeyName] = useState("");
  const [expiration, setExpiration] = useState("");
  const [rateLimitMax, setRateLimitMax] = useState("100");
  const [rateLimitSeconds, setRateLimitSeconds] = useState("60");
  const [scopesText, setScopesText] = useState("*");

  const [generatedKey, setGeneratedKey] = useState("");
  const [copied, setCopied] = useState(false);

  const [usage, setUsage] = useState(null);
  const [usageDays, setUsageDays] = useState(7);
  const [rateLimits, setRateLimits] = useState({});
  const [rateLimitInfo, setRateLimitInfo] = useState(null);

  const loadDashboard = useCallback(async (credential = apiKey) => {
    if (!credential.trim()) {
      setError("Enter a project API key to continue.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
     const [keyData, insightData] = await Promise.all([
  getApiKeys(credential, { status: "all" }),
  getApiKeyInsights(credential)
]);

const loadedKeys = Array.isArray(keyData) ? keyData : [];

setKeys(loadedKeys);
setInsights(insightData);

const activeKeys = loadedKeys.filter(
  (key) => getKeyStatus(key) === "Active"
);

const rateLimitResults = await Promise.all(
  activeKeys.map(async (key) => {
    try {
      const info = await getApiKeyRateLimit(
        credential,
        key.id
      );

      return [key.id, info];
    } catch {
      return [key.id, null];
    }
  })
);

setRateLimits(
  Object.fromEntries(rateLimitResults)
);

setConnected(true);
    } catch (err) {
      setConnected(false);
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          "Unable to load API keys. Check your API key and try again."
      );
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

    const refreshRateLimits = useCallback(async () => {
    if (!apiKey.trim() || !connected) return;

    const activeKeys = keys.filter(
      (key) => getKeyStatus(key) === "Active"
    );

    const results = await Promise.all(
      activeKeys.map(async (key) => {
        try {
          const info = await getApiKeyRateLimit(
            apiKey,
            key.id
          );

          return [key.id, info];
        } catch {
          return [key.id, null];
        }
      })
    );

    setRateLimits(Object.fromEntries(results));
  }, [apiKey, connected, keys]);

  useEffect(() => {
    if (!connected || !apiKey.trim()) return;

    const intervalId = window.setInterval(() => {
      refreshRateLimits();
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [connected, apiKey, refreshRateLimits]);
 
  useEffect(() => {
    return () => {
      setApiKey("");
    };
  }, []);

  const filteredKeys = useMemo(() => {
    return keys.filter((key) => {
      const status = getKeyStatus(key);

      const matchesStatus =
        statusFilter === "all" ||
        status.toLowerCase() === statusFilter;

      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        (key.name || "").toLowerCase().includes(query) ||
        (key.key_prefix || "").toLowerCase().includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [keys, statusFilter, search]);

  const activeCount = keys.filter(
    (key) => getKeyStatus(key) === "Active"
  ).length;

  const revokedCount = keys.filter(
    (key) => getKeyStatus(key) === "Revoked"
  ).length;

  const expiredCount = keys.filter(
    (key) => getKeyStatus(key) === "Expired"
  ).length;

  function openCreateModal() {
    setKeyName("");
    setExpiration("");
    setRateLimitMax("100");
    setRateLimitSeconds("60");
    setScopesText("*");
    setGeneratedKey("");
    setCopied(false);
    setError("");
    setModal("create");
  }

  function openSettings(key) {
    setSelectedKey(key);
    setRateLimitMax(String(key.rate_limit_max ?? 100));
    setRateLimitSeconds(
      String((key.rate_limit_window_ms ?? 60000) / 1000)
    );
    setScopesText(
      Array.isArray(key.scopes) ? key.scopes.join(", ") : "*"
    );
    setRateLimitInfo(null);
    setError("");
    setModal("settings");

    getApiKeyRateLimit(apiKey, key.id)
      .then(setRateLimitInfo)
      .catch(() => setRateLimitInfo(null));
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError("");

    const limit = Number(rateLimitMax);
    const seconds = Number(rateLimitSeconds);

    if (!keyName.trim()) {
      setError("API key name is required.");
      return;
    }

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      !Number.isInteger(seconds) ||
      seconds < 1
    ) {
      setError("Enter a valid rate limit and time window.");
      return;
    }

    const scopes = scopesText
      .split(",")
      .map((scope) => scope.trim())
      .filter(Boolean);

    if (scopes.length === 0) {
      setError("Enter at least one scope.");
      return;
    }

    setSaving(true);

    try {
      const result = await createApiKey(apiKey, {
        name: keyName.trim(),
        expiresAt: expiration
          ? new Date(expiration).toISOString()
          : null,
        rateLimitMax: limit,
        rateLimitWindowMs: seconds * 1000,
        scopes
      });

      setGeneratedKey(result.key || "");
      setSuccess("API key created successfully.");
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          "Unable to create API key."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSettings(event) {
    event.preventDefault();
    setError("");

    const limit = Number(rateLimitMax);
    const seconds = Number(rateLimitSeconds);

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      !Number.isInteger(seconds) ||
      seconds < 1
    ) {
      setError("Enter a valid rate limit and time window.");
      return;
    }

    const scopes = scopesText
      .split(",")
      .map((scope) => scope.trim())
      .filter(Boolean);

    if (scopes.length === 0) {
      setError("Enter at least one scope.");
      return;
    }

    setSaving(true);

    try {
      await updateApiKeyRateLimit(apiKey, selectedKey.id, {
        rateLimitMax: limit,
        rateLimitWindowMs: seconds * 1000
      });

      await updateApiKeyScopes(apiKey, selectedKey.id, scopes);

      setSuccess("API key settings updated.");
      setModal(null);
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          "Unable to update API key settings."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke() {
    if (!selectedKey) return;

    setSaving(true);
    setError("");

    try {
      await revokeApiKey(apiKey, selectedKey.id);

      setModal(null);
      setSelectedKey(null);
      setSuccess("API key revoked successfully.");
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          "Unable to revoke API key."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRotate() {
    if (!selectedKey) return;

    setSaving(true);
    setError("");

    try {
      const result = await rotateApiKey(apiKey, selectedKey.id);

      setGeneratedKey(result.key || "");
      setModal("generated");
      setSelectedKey(null);
      setCopied(false);

      // The old key has been revoked. The new key is displayed only once.
      setSuccess("API key rotated successfully.");
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          "Unable to rotate API key."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleShowUsage(key) {
    setSelectedKey(key);
    setUsage(null);
    setUsageDays(7);
    setError("");
    setModal("usage");
    setSaving(true);

    try {
      const result = await getApiKeyUsage(apiKey, key.id, 7);
      setUsage(result);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          "Unable to load usage information."
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeUsagePeriod(days) {
    setUsageDays(days);
    setUsage(null);
    setSaving(true);
    setError("");

    try {
      const result = await getApiKeyUsage(
        apiKey,
        selectedKey.id,
        days
      );
      setUsage(result);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          "Unable to load usage information."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(generatedKey);
      setCopied(true);
    } catch {
      setError("Unable to copy automatically. Select and copy the key manually.");
    }
  }

  function closeModal() {
    setModal(null);
    setSelectedKey(null);
    setGeneratedKey("");
    setUsage(null);
    setError("");
    setCopied(false);
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <KeyRound size={19} />
            </div>
            <span className="text-xl font-semibold tracking-tight">
              keyflux
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>

            <button
              onClick={onLogout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <button
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft size={16} />
          Back to projects
        </button>

        <section className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-500">
              {project.name}
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              API Key Management
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Create, monitor and manage your project API keys.
            </p>
          </div>

          {connected && (
            <button
              onClick={openCreateModal}
              className={`inline-flex items-center gap-2 ${buttonClass}`}
            >
              <Plus size={17} />
              Create API key
            </button>
          )}
        </section>

        {!connected ? (
          <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h2 className="font-semibold">Connect to your project</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter an active project API key to load its key dashboard.
                </p>
              </div>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                loadDashboard();
              }}
              className="mt-6"
            >
              <label
                htmlFor="management-api-key"
                className="mb-2 block text-sm font-medium"
              >
                Project API key
              </label>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <input
                    id="management-api-key"
                    type={showApiKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="kf_live_..."
                    autoComplete="off"
                    className={`${inputClass} pr-12 font-mono`}
                  />

                  <button
                    type="button"
                    onClick={() => setShowApiKey((value) => !value)}
                    aria-label={showApiKey ? "Hide API key" : "Show API key"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || !apiKey.trim()}
                  className={buttonClass}
                >
                  {loading ? "Connecting..." : "Connect"}
                </button>
              </div>

              <p className="mt-2 text-xs text-slate-500">
                Your key stays in this page's memory and is not saved to local storage.
              </p>
            </form>
          </section>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Total keys"
                value={keys.length}
                description="All keys in this project"
                icon={KeyRound}
              />
              <MetricCard
                label="Active keys"
                value={activeCount}
                description="Currently usable keys"
                icon={ShieldCheck}
              />
              <MetricCard
                label="Expired keys"
                value={expiredCount}
                description="Past their expiration date"
                icon={Clock}
              />
              <MetricCard
                label="Revoked keys"
                value={revokedCount}
                description="Manually disabled keys"
                icon={Ban}
              />
            </div>

            {insights && (
              <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-semibold">Key insights</h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-2xl font-semibold">
                      {insights.unused_count ?? 0}
                    </p>
                    <p className="text-sm text-slate-500">Unused keys</p>
                  </div>
                  <div>
                    <p className="text-2xl font-semibold">
                      {insights.recently_used_count ?? 0}
                    </p>
                    <p className="text-sm text-slate-500">
                      Recently used keys
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl font-semibold">
                      {insights.expiring_soon_count ?? 0}
                    </p>
                    <p className="text-sm text-slate-500">
                      Expiring soon
                    </p>
                  </div>
                </div>
              </section>
            )}

            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Your API keys</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Only key prefixes are shown. Full keys cannot be retrieved.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => loadDashboard()}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white disabled:opacity-60"
                  >
                    <RefreshCw size={15} />
                    Refresh
                  </button>

                  <button
                    onClick={() => {
                      setConnected(false);
                      setApiKey("");
                      setKeys([]);
                      setInsights(null);
                      setError("");
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white"
                  >
                    Disconnect
                  </button>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name or key prefix..."
                    className={`${inputClass} pl-10`}
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={`${inputClass} sm:w-44`}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="revoked">Revoked</option>
                </select>
              </div>

              {loading ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-white py-16 text-center">
                  <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900" />
                  <p className="mt-4 text-sm text-slate-500">
                    Loading API keys...
                  </p>
                </div>
              ) : filteredKeys.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                  <KeyRound size={28} className="mx-auto text-slate-400" />
                  <h3 className="mt-4 font-semibold">No API keys found</h3>
                  <p className="mt-2 text-sm text-slate-500">
                    Try another filter or create a new API key.
                  </p>
                  <button
                    onClick={openCreateModal}
                    className={`mt-5 ${buttonClass}`}
                  >
                    <Plus size={16} className="mr-2 inline" />
                    Create API key
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {filteredKeys.map((key) => {
                    const status = getKeyStatus(key);

                    return (
                      <article
                        key={key.id}
                        className="rounded-xl border border-slate-200 bg-white p-5"
                      >
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-3">
                              <h3 className="font-semibold">
                                {key.name}
                              </h3>
                              <StatusBadge status={status} />
                              <ActivityBadge status={getActivityStatus(key)} />
                            </div>

                            <p className="mt-2 break-all font-mono text-sm text-slate-600">
                              {key.key_prefix}••••••••
                            </p>

                            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                              <span>
                                Created: {formatDate(key.created_at)}
                              </span>
                              <span>
                                Last used: {formatDate(key.last_used_at)}
                              </span>
                              <span>
                                Expires: {formatDate(key.expires_at)}
                              </span>
                            </div>

                            {status === "Active" && (
                              <div className="mt-4 max-w-xl">
                                {rateLimits[key.id] ? (
                                  <>
                                    <div className="mb-2 flex items-center justify-between text-xs">
                                      <span className="font-medium text-slate-700">Rate limit usage</span>
                                      <span className="text-slate-500">
                                        {rateLimits[key.id].requestsUsed} / {rateLimits[key.id].limit} requests ({rateLimits[key.id].usagePercentage}%)
                                      </span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className={`h-full rounded-full transition-all ${
                                          rateLimits[key.id].usagePercentage >= 100
                                            ? "bg-red-500"
                                            : rateLimits[key.id].usagePercentage >= 80
                                              ? "bg-amber-500"
                                              : "bg-emerald-500"
                                        }`}
                                        style={{ width: `${rateLimits[key.id].usagePercentage}%` }}
                                      />
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">
                                      {rateLimits[key.id].requestsRemaining} requests remaining
                                    </p>
                                  </>
                                ) : (
                                  <p className="text-xs text-slate-400">
                                    Rate-limit information unavailable
                                  </p>
                                )}
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2">
                              {(key.scopes || ["*"]).map((scope) => (
                                <span
                                  key={scope}
                                  className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600"
                                >
                                  {scope}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 lg:justify-end">
                            <button
                              onClick={() => handleShowUsage(key)}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Activity size={15} />
                              Usage
                            </button>

                            {status === "Active" && (
                              <>
                                <button
                                  onClick={() => openSettings(key)}
                                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Settings size={15} />
                                  Settings
                                </button>

                                <button
                                  onClick={() => {
                                    setSelectedKey(key);
                                    setError("");
                                    setModal("rotate");
                                  }}
                                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <RotateCw size={15} />
                                  Rotate
                                </button>

                                <button
                                  onClick={() => {
                                    setSelectedKey(key);
                                    setError("");
                                    setModal("revoke");
                                  }}
                                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                                >
                                  <Ban size={15} />
                                  Revoke
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <span>{success}</span>
            <button onClick={() => setSuccess("")} aria-label="Dismiss message">
              <X size={16} />
            </button>
          </div>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4">
          <div className="my-8 w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">
                  {modal === "create" && (generatedKey ? "API key created" : "Create API key")}
                  {modal === "settings" && "API key settings"}
                  {modal === "rotate" && "Rotate API key"}
                  {modal === "revoke" && "Revoke API key"}
                  {modal === "generated" && "Replacement API key"}
                  {modal === "usage" && "API key usage"}
                </h2>
                {selectedKey && (
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedKey.name}
                  </p>
                )}
              </div>

              <button
                onClick={closeModal}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            {modal === "create" && !generatedKey && (
              <form onSubmit={handleCreate} className="mt-6 space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Key name
                  </label>
                  <input
                    value={keyName}
                    onChange={(event) => setKeyName(event.target.value)}
                    maxLength={100}
                    required
                    className={inputClass}
                    placeholder="Production API key"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Expiration (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={expiration}
                    onChange={(event) => setExpiration(event.target.value)}
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Leave empty for a key that does not expire.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Requests per window
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={rateLimitMax}
                      onChange={(event) => setRateLimitMax(event.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Window (seconds)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={rateLimitSeconds}
                      onChange={(event) => setRateLimitSeconds(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Scopes
                  </label>
                  <input
                    value={scopesText}
                    onChange={(event) => setScopesText(event.target.value)}
                    className={inputClass}
                    placeholder="* or GET:/api/v1/protected"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Separate multiple scopes with commas. Use * for full access.
                  </p>
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className={buttonClass}>
                    {saving ? "Creating..." : "Create key"}
                  </button>
                </div>
              </form>
            )}

            {(modal === "create" && generatedKey) || modal === "generated" ? (
              <div className="mt-6 space-y-5">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="font-semibold text-amber-900">
                    Save this API key now
                  </p>
                  <p className="mt-1 text-sm text-amber-800">
                    This is the only time the complete key will be displayed.
                    Copy it and store it securely.
                  </p>
                </div>

                <textarea
                  readOnly
                  rows={3}
                  value={generatedKey}
                  className="w-full resize-none break-all rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-sm"
                />

                <div className="flex justify-end gap-3">
                  <button
                    onClick={handleCopy}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? "Copied" : "Copy key"}
                  </button>
                  <button onClick={closeModal} className={buttonClass}>
                    Done
                  </button>
                </div>
              </div>
            ) : null}

            {modal === "settings" && (
              <form onSubmit={handleSaveSettings} className="mt-6 space-y-4">
                <div className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="font-medium">Current usage window</p>
                  {rateLimitInfo ? (
                    <p className="mt-1 text-slate-600">
                      {rateLimitInfo.requestsUsed} used ·{" "}
                      {rateLimitInfo.requestsRemaining} remaining ·{" "}
                      {rateLimitInfo.usagePercentage}% usage
                    </p>
                  ) : (
                    <p className="mt-1 text-slate-500">
                      Loading rate-limit information...
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Requests per window
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={rateLimitMax}
                      onChange={(event) => setRateLimitMax(event.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Window (seconds)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={rateLimitSeconds}
                      onChange={(event) => setRateLimitSeconds(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Scopes
                  </label>
                  <input
                    value={scopesText}
                    onChange={(event) => setScopesText(event.target.value)}
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Separate multiple scopes with commas. Use * for full access.
                  </p>
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className={buttonClass}>
                    {saving ? "Saving..." : "Save settings"}
                  </button>
                </div>
              </form>
            )}

            {modal === "rotate" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-slate-600">
                  Rotating this key creates a replacement and revokes the
                  existing key. Any application using the old key must be
                  updated with the replacement.
                </p>
                <p className="text-sm font-medium text-slate-800">
                  This action cannot be undone.
                </p>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end gap-3">
                  <button
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRotate}
                    disabled={saving}
                    className={buttonClass}
                  >
                    {saving ? "Rotating..." : "Rotate key"}
                  </button>
                </div>
              </div>
            )}

            {modal === "revoke" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-slate-600">
                  Are you sure you want to revoke this API key? Applications
                  using it will immediately lose access.
                </p>
                <p className="text-sm font-medium text-red-600">
                  This action cannot be undone.
                </p>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end gap-3">
                  <button
                    onClick={closeModal}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRevoke}
                    disabled={saving}
                    className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {saving ? "Revoking..." : "Revoke key"}
                  </button>
                </div>
              </div>
            )}

          {modal === "usage" && (
  <div className="mt-6 space-y-6">
    {/* Period selector */}
    <div className="flex gap-2">
      {[7, 30, 90].map((days) => (
        <button
          key={days}
          onClick={() => changeUsagePeriod(days)}
          className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
            usageDays === days
              ? "bg-slate-900 text-white"
              : "border border-slate-300 text-slate-600 hover:bg-slate-50"
          }`}
        >
          {days} days
        </button>
      ))}
    </div>

    {saving ? (
      <p className="py-12 text-center text-sm text-slate-500">
        Loading usage...
      </p>
    ) : usage ? (
      <>
        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "Total requests",
              value: usage.total_requests
            },
            {
              label: "Successful",
              value: usage.successful_requests
            },
            {
              label: "Failed",
              value: usage.failed_requests
            },
            {
              label: "Avg. response",
              value: `${Number(
                usage.average_response_time_ms || 0
              ).toFixed(2)} ms`
            }
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs font-medium text-slate-500">
                {item.label}
              </p>
              <p className="mt-2 text-xl font-semibold text-slate-900">
                {item.value ?? 0}
              </p>
            </div>
          ))}
        </div>

        {/* Daily request activity */}
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Daily request activity
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Request trends over the selected period
            </p>
          </div>

          {usage.timeline?.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={usage.timeline}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value) =>
                      new Date(value + "T00:00:00").toLocaleDateString(
                        undefined,
                        { day: "numeric", month: "short" }
                      )
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="successful_requests"
                    name="Successful"
                    stackId="1"
                    stroke="#16a34a"
                    fill="#16a34a"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="client_errors"
                    name="Client errors"
                    stackId="1"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="server_errors"
                    name="Server errors"
                    stackId="1"
                    stroke="#dc2626"
                    fill="#dc2626"
                    fillOpacity={0.15}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500">
              No daily request activity recorded for this period.
            </p>
          )}
        </div>

        {/* Success vs failed breakdown */}
        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900">
            Success vs failed requests
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Request outcome breakdown
          </p>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  {
                    name: "Successful",
                    requests: Number(usage.successful_requests || 0)
                  },
                  {
                    name: "Failed",
                    requests: Number(usage.failed_requests || 0)
                  }
                ]}
                layout="vertical"
                margin={{ left: 10, right: 20 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={85}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="requests"
                  name="Requests"
                  fill="#334155"
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Error breakdown */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-700">
              Client errors (4xx)
            </p>
            <p className="mt-2 text-xl font-semibold text-amber-900">
              {usage.client_errors ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-red-50 p-4">
            <p className="text-xs font-medium text-red-700">
              Server errors (5xx)
            </p>
            <p className="mt-2 text-xl font-semibold text-red-900">
              {usage.server_errors ?? 0}
            </p>
          </div>
        </div>
      </>
    ) : (
      <p className="py-12 text-center text-sm text-slate-500">
        No usage data available.
      </p>
    )}

    {error && (
      <p className="text-sm text-red-600">{error}</p>
    )}

             <div className="flex justify-end">
      <button onClick={closeModal} className={buttonClass}>
        Close
      </button>
    </div>
  </div>
)}

          </div>
        </div>
      )}
    </main>
  );
}



