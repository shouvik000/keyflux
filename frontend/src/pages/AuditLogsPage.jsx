import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X
} from "lucide-react";
import { getAuditLogs } from "../services/auditLogsApi";

const EVENT_TYPES = [
  "API_KEY_CREATED",
  "API_KEY_ROTATED",
  "API_KEY_REVOKED",
  "API_KEY_RATE_LIMIT_UPDATED",
  "API_KEY_SCOPES_UPDATED",
  "API_KEY_AUTH_FAILED",
  "API_KEY_SCOPE_DENIED",
  "API_KEY_RATE_LIMIT_EXCEEDED"
];

function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

function formatEventName(value) {
  return (value || "UNKNOWN")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getEventStyle(eventType) {
  if (eventType?.includes("FAILED") || eventType?.includes("DENIED") ||
      eventType?.includes("EXCEEDED")) {
    return "bg-red-50 text-red-700 border-red-200";
  }

  if (eventType?.includes("REVOKED") || eventType?.includes("ROTATED")) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }

  return "bg-slate-100 text-slate-700 border-slate-200";
}

function DetailRow({ label, value }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-slate-100 py-3 sm:grid-cols-3">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="break-all text-sm text-slate-800 sm:col-span-2">
        {value ?? "-"}
      </p>
    </div>
  );
}

export default function AuditLogsPage({
  project,
  user,
  onBack,
  onLogout
}) {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [auditData, setAuditData] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventType, setEventType] = useState("");
  const [apiKeyId, setApiKeyId] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({
    eventType: "",
    apiKeyId: ""
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadAuditLogs({
    key = apiKey,
    nextPage = page,
    filters = appliedFilters
  } = {}) {
    if (!key.trim()) {
      setError("Enter a project API key to load audit logs.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getAuditLogs(key, {
        page: nextPage,
        limit: 20,
        eventType: filters.eventType || undefined,
        apiKeyId: filters.apiKeyId || undefined
      });

      setAuditData(result);
      setPage(nextPage);
      setAppliedFilters(filters);
    } catch (requestError) {
      setAuditData(null);
      setError(
        requestError.response?.data?.error?.message ||
        requestError.response?.data?.message ||
        requestError.message ||
        "Unable to load audit logs."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleConnect(event) {
    event.preventDefault();

    loadAuditLogs({
      key: apiKey,
      nextPage: 1,
      filters: {
        eventType,
        apiKeyId: apiKeyId.trim()
      }
    });
  }

  function handleFilterSubmit(event) {
    event.preventDefault();

    loadAuditLogs({
      nextPage: 1,
      filters: {
        eventType,
        apiKeyId: apiKeyId.trim()
      }
    });
  }

  function disconnectKey() {
    setApiKey("");
    setShowKey(false);
    setAuditData(null);
    setSelectedEvent(null);
    setEventType("");
    setApiKeyId("");
    setAppliedFilters({ eventType: "", apiKeyId: "" });
    setPage(1);
    setError("");
  }

  useEffect(() => {
    return () => {
      setApiKey("");
    };
  }, []);

  const logs = Array.isArray(auditData?.logs)
    ? auditData.logs
    : [];

  const pagination = auditData?.pagination || {};
  const isConnected = Boolean(auditData);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <ShieldCheck size={19} />
            </div>

            <div>
              <h1 className="text-lg font-bold tracking-tight">keyflux</h1>
              <p className="text-xs text-slate-500">API Management</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>

            <button
              onClick={onLogout}
              className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <button
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft size={16} />
          Back to projects
        </button>

        <section className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
              <Activity size={16} />
              Project security
            </div>

            <h2 className="mt-2 text-3xl font-semibold tracking-tight">
              Audit Logs
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Review security events and API key activity for{" "}
              <span className="font-medium text-slate-700">
                {project.name}
              </span>
              .
            </p>
          </div>

          {isConnected && (
            <button
              onClick={() => loadAuditLogs()}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          )}
        </section>

        {!isConnected && (
          <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-slate-100 p-2.5 text-slate-600">
                <KeyRound size={20} />
              </div>

              <div>
                <h3 className="font-semibold">Connect your API key</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Enter an active API key belonging to this project to retrieve
                  its security audit history.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleConnect}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste your kf_live_ API key"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-100"
              />

              <button
                type="button"
                onClick={() => setShowKey((current) => !current)}
                className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                {showKey ? "Hide key" : "Show key"}
              </button>

              <button
                type="submit"
                disabled={loading || !apiKey.trim()}
                className="rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Connecting..." : "Load audit logs"}
              </button>
            </form>

            <p className="mt-3 text-xs text-slate-400">
              Your key stays in this page's temporary memory and is not saved
              to local storage.
            </p>
          </section>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{error}</p>
            {isConnected && (
              <button
                onClick={() => loadAuditLogs()}
                className="shrink-0 font-medium underline"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {isConnected && (
          <>
            <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm text-slate-500">Total audit events</p>
                <p className="mt-2 text-3xl font-semibold">
                  {Number(pagination.total || 0).toLocaleString()}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 sm:col-span-2">
                <p className="text-sm text-slate-500">Connected project</p>
                <p className="mt-2 truncate text-base font-semibold">
                  {project.name}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Project #{project.id}
                </p>
              </div>
            </section>

            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Filter audit events</h3>

                <button
                  onClick={disconnectKey}
                  className="text-sm font-medium text-slate-500 transition hover:text-slate-900"
                >
                  Disconnect API key
                </button>
              </div>

              <form
                onSubmit={handleFilterSubmit}
                className="grid grid-cols-1 gap-3 md:grid-cols-3"
              >
                <select
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                >
                  <option value="">All event types</option>
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {formatEventName(type)}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  min="1"
                  step="1"
                  value={apiKeyId}
                  onChange={(event) => setApiKeyId(event.target.value)}
                  placeholder="Filter by API key ID"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
                >
                  Apply filters
                </button>
              </form>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="font-semibold">Event history</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Latest security and API key events
                  </p>
                </div>

                <span className="text-sm text-slate-500">
                  Page {pagination.page || page} of {pagination.totalPages || 0}
                </span>
              </div>

              {loading ? (
                <div className="py-16 text-center">
                  <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900" />
                  <p className="mt-4 text-sm text-slate-500">
                    Loading audit events...
                  </p>
                </div>
              ) : logs.length === 0 ? (
                <div className="px-5 py-16 text-center">
                  <ShieldCheck className="mx-auto text-slate-300" size={32} />
                  <h4 className="mt-3 font-semibold">No audit events found</h4>
                  <p className="mt-1 text-sm text-slate-500">
                    Events will appear here as API key activity is recorded.
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-5 py-3 font-medium">Event</th>
                          <th className="px-5 py-3 font-medium">Actor</th>
                          <th className="px-5 py-3 font-medium">Target key</th>
                          <th className="px-5 py-3 font-medium">IP address</th>
                          <th className="px-5 py-3 font-medium">Date</th>
                          <th className="px-5 py-3 text-right font-medium">Details</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {logs.map((log) => (
                          <tr key={log.id} className="transition hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-medium ${getEventStyle(log.event_type)}`}>
                                {formatEventName(log.event_type)}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-slate-600">
                              {log.actor_user_id
                                ? `User #${log.actor_user_id}`
                                : log.actor_api_key_id
                                  ? `API key #${log.actor_api_key_id}`
                                  : "System / Unknown"}
                            </td>

                            <td className="px-5 py-4 text-slate-600">
                              {log.target_api_key_id
                                ? `#${log.target_api_key_id}`
                                : "-"}
                            </td>

                            <td className="px-5 py-4 font-mono text-xs text-slate-500">
                              {log.ip_address || "-"}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                              {formatDate(log.created_at)}
                            </td>

                            <td className="px-5 py-4 text-right">
                              <button
                                onClick={() => setSelectedEvent(log)}
                                aria-label={`View details for event ${log.id}`}
                                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Eye size={17} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
                    <p className="text-sm text-slate-500">
                      Showing {logs.length} of {pagination.total || 0} events
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => loadAuditLogs({ nextPage: page - 1 })}
                        disabled={!pagination.hasPreviousPage || loading}
                        className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft size={16} />
                        Previous
                      </button>

                      <button
                        onClick={() => loadAuditLogs({ nextPage: page + 1 })}
                        disabled={!pagination.hasNextPage || loading}
                        className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Audit event #{selectedEvent.id}
                </p>
                <h3 className="mt-1 text-xl font-semibold">
                  {formatEventName(selectedEvent.event_type)}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {formatDate(selectedEvent.created_at)}
                </p>
              </div>

              <button
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <div className="mt-5">
              <DetailRow label="Actor user ID" value={selectedEvent.actor_user_id} />
              <DetailRow label="Actor API key ID" value={selectedEvent.actor_api_key_id} />
              <DetailRow label="Target API key ID" value={selectedEvent.target_api_key_id} />
              <DetailRow label="IP address" value={selectedEvent.ip_address} />
              <DetailRow label="User agent" value={selectedEvent.user_agent} />
            </div>

            <div className="mt-5">
              <h4 className="mb-2 text-sm font-semibold">Event metadata</h4>
              <pre className="max-h-64 overflow-auto rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-700">
                {JSON.stringify(selectedEvent.metadata || {}, null, 2)}
              </pre>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
