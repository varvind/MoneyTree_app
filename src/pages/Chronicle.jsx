import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

const monthOptions = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" }
];

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatMonth = (month, year) =>
  new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });

const formatPercent = (value) =>
  `${value >= 0 ? "+" : ""}${Number(value || 0).toFixed(1)}%`;

const parseApiError = async (response, fallbackMessage) => {
  const contentType = response.headers.get("content-type") || "";
  const raw = await response.text();
  if (raw.includes("/login?error=redirect")) {
    return "Session expired. Please log in again.";
  }
  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      return parsed.error || parsed.message || parsed.exception || fallbackMessage;
    } catch {
      return raw || fallbackMessage;
    }
  }
  return raw || fallbackMessage;
};

const buildChronicleItems = (history) => {
  const sorted = [...history].sort((a, b) => a.year - b.year || a.month - b.month);

  const withSourceChange = sorted.map((item, index) => {
    const previous = sorted[index - 1];
    const previousByFamily = new Map(
      (previous?.sources || []).map((source) => [source.sourceFamilyId || source.id, source.amount])
    );

    const sources = (item.sources || []).map((source) => {
      const familyId = source.sourceFamilyId || source.id;
      const previousAmount = Number(previousByFamily.get(familyId) ?? 0);
      const currentAmount = Number(source.amount ?? 0);
      const movement =
        previousAmount === 0 ? 0 : ((currentAmount - previousAmount) / previousAmount) * 100;
      const direction = movement > 0 ? "up" : movement < 0 ? "down" : "neutral";
      return {
        ...source,
        direction,
        movementLabel: formatPercent(movement),
        amountLabel: formatMoney(currentAmount),
        category: source.description?.trim() || "Source"
      };
    });

    return {
      ...item,
      monthLabel: formatMonth(item.month, item.year),
      networthLabel: formatMoney(item.totalAmount),
      growthLabel: formatPercent(item.percentGrowthSinceLastMonth),
      note: `${sources.length} sources tracked`,
      sources
    };
  });

  return withSourceChange.reverse();
};

export default function Chronicle({ hideNumbers = false }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openMonth, setOpenMonth] = useState("");
  const [sources, setSources] = useState([]);
  const [showHistoricalForm, setShowHistoricalForm] = useState(false);
  const [selectedSourceIds, setSelectedSourceIds] = useState([]);
  const [amounts, setAmounts] = useState({});
  const [submitLoading, setSubmitLoading] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState("");
  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentYear = today.getFullYear();
  const latestAllowedMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const latestAllowedYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  const [month, setMonth] = useState(latestAllowedMonth);
  const [year, setYear] = useState(latestAllowedYear);
  const isLoggedIn = Boolean(localStorage.getItem("accessToken"));

  useEffect(() => {
    const fetchHistory = async () => {
      if (!isLoggedIn) return;
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("accessToken");
        const response = await fetch(`${API_BASE}/get/networth/history`, {
          method: "GET",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });

        if (response.type === "opaqueredirect" || response.status === 302) {
          throw new Error("Session expired. Please log in again.");
        }
        if (!response.ok) {
          throw new Error("Unable to load historical data.");
        }
        const data = await response.json();
        const rows = Array.isArray(data.networth_data) ? data.networth_data : [];
        setHistory(rows);
        setOpenMonth(rows[rows.length - 1]?.id || "");
      } catch (err) {
        setError(err.message || "Unable to load historical data.");
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [isLoggedIn]);

  useEffect(() => {
    const fetchSources = async () => {
      if (!isLoggedIn) return;
      try {
        const token = localStorage.getItem("accessToken");
        const response = await fetch(`${API_BASE}/get/sources`, {
          method: "GET",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });
        if (!response.ok) {
          throw new Error("Unable to load sources for historical form.");
        }
        const data = await response.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      } catch {
        setSources([]);
      }
    };
    fetchSources();
  }, [isLoggedIn]);

  useEffect(() => {
    if (year === latestAllowedYear && month > latestAllowedMonth) {
      setMonth(latestAllowedMonth);
    }
  }, [year, month, latestAllowedMonth, latestAllowedYear]);

  const items = useMemo(() => buildChronicleItems(history), [history]);
  const selectedSources = useMemo(
    () => sources.filter((source) => selectedSourceIds.includes(source.id)),
    [sources, selectedSourceIds]
  );
  const availableMonthOptions = useMemo(() => {
    if (year < latestAllowedYear) return monthOptions;
    return monthOptions.map((item) => ({
      ...item,
      disabled: item.value > latestAllowedMonth
    }));
  }, [year, latestAllowedYear, latestAllowedMonth]);
  const renderValue = (value) => (hideNumbers ? "••••••" : value);
  const renderCount = (value) => (hideNumbers ? "••" : value);

  const toggleSource = (sourceId) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  };

  const handleAmountChange = (sourceId, value) => {
    setAmounts((prev) => ({ ...prev, [sourceId]: value }));
  };

  const handleHistoricalSubmit = async (event) => {
    event.preventDefault();
    setFormMessage("");
    setFormError("");

    if (
      year > latestAllowedYear ||
      (year === latestAllowedYear && month > latestAllowedMonth)
    ) {
      setFormError("Current/future month is not allowed. Edit current month on Home.");
      return;
    }

    const entries = selectedSources
      .filter((source) => amounts[source.id] !== "" && !Number.isNaN(Number(amounts[source.id])))
      .map((source) => {
        const entry = {
          title: source.title,
          amount: Number(amounts[source.id]),
          sourceFamilyId: (source.sourceFamilyId || source.id || "").trim()
        };
        if ((source.description || "").trim()) {
          entry.description = source.description.trim();
        }
        return entry;
      });

    if (entries.length === 0) {
      setFormError("Pick at least one source and enter at least one amount.");
      return;
    }

    setSubmitLoading(true);
    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch(`${API_BASE}/add/networth/history`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          month: Number(month),
          year: Number(year),
          entries
        })
      });

      const raw = await response.text();
      let parsed = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }

      const backendMessage =
        parsed?.message || parsed?.error || parsed?.exception || raw || "";

      if (response.type === "opaqueredirect" || response.status === 0) {
        throw new Error("Request was blocked or redirected before reaching the API.");
      }

      if (!response.ok || backendMessage.toLowerCase().includes("error")) {
        const fallback = `Unable to add historical data (HTTP ${response.status}).`;
        throw new Error(backendMessage || fallback);
      }

      setFormMessage(backendMessage || "Successfully added historical data");
      setSelectedSourceIds([]);
      setAmounts({});
      setShowHistoricalForm(false);

      const refresh = await fetch(`${API_BASE}/get/networth/history`, {
        method: "GET",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });
      if (refresh.ok) {
        const data = await refresh.json();
        const rows = Array.isArray(data.networth_data) ? data.networth_data : [];
        setHistory(rows);
      }
    } catch (err) {
      setFormError(err.message || "Unable to add historical data.");
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <section className="chronicle">
      <div className="chronicle-hero">
        <p className="eyebrow">Historical data</p>
        <h1 className="chronicle-title">MoneyTree Chronicle</h1>
        <p className="chronicle-subtitle">
          Month-by-month net worth snapshots and source breakdowns.
        </p>
      </div>

      <div className="chronicle-panel">
        <div className="chronicle-panel-header">
          <div className="chronicle-panel-header-row">
            <h2>Net Worth Timeline</h2>
            <button
              className="ghost"
              type="button"
              onClick={() => {
                setShowHistoricalForm((prev) => !prev);
                setFormError("");
                setFormMessage("");
              }}
            >
              {showHistoricalForm ? "Close form" : "Add historical data"}
            </button>
          </div>
          <p>Your historical snapshots in reverse chronological order.</p>
        </div>
        {showHistoricalForm && (
          <form className="historical-builder chronicle-historical-form" onSubmit={handleHistoricalSubmit}>
            <div className="historical-meta">
              <label>
                Month
                <select
                  value={month}
                  onChange={(event) => setMonth(Number(event.target.value))}
                >
                  {availableMonthOptions.map((item) => (
                    <option key={item.value} value={item.value} disabled={item.disabled}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Year
                <input
                  type="number"
                  min="1900"
                  max={latestAllowedYear}
                  value={year}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (Number.isNaN(next)) return;
                    if (next > latestAllowedYear) {
                      setYear(latestAllowedYear);
                      return;
                    }
                    setYear(next);
                  }}
                  required
                />
              </label>
            </div>
            <div className="historical-source-picker">
              <h3>Select Sources</h3>
              <p>Pick sources currently on profile, then enter that month&apos;s amount.</p>
              <div className="historical-source-list">
                {sources.map((source) => (
                  <label key={source.id} className="historical-source-item">
                    <input
                      type="checkbox"
                      checked={selectedSourceIds.includes(source.id)}
                      onChange={() => toggleSource(source.id)}
                    />
                    <span>{source.title}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="historical-amounts">
              <h3>Monthly Amounts</h3>
              {selectedSources.length === 0 ? (
                <p className="form-message">Select at least one source.</p>
              ) : (
                <div className="historical-amount-grid">
                  {selectedSources.map((source) => (
                    <label key={source.id}>
                      {source.title}
                      <input
                        type="number"
                        step="0.01"
                        value={amounts[source.id] ?? ""}
                        onChange={(event) => handleAmountChange(source.id, event.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="historical-actions">
              <button className="cta" type="submit" disabled={submitLoading}>
                {submitLoading ? "Saving..." : "Save historical month"}
              </button>
            </div>
            {formError && <p className="form-message error">{formError}</p>}
            {formMessage && <p className="form-message success">{formMessage}</p>}
          </form>
        )}
        {loading && <p className="form-message">Loading historical data...</p>}
        {error && <p className="form-message error">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <div className="empty-state">
            <p>You do not have historical data yet.</p>
            <button
              className="cta"
              type="button"
              onClick={() => setShowHistoricalForm(true)}
            >
              Add historical data
            </button>
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <div className="chronicle-list">
            {items.map((item) => (
              <article
                className={`chronicle-item ${openMonth === item.id ? "open" : ""}`}
                key={item.id}
              >
                <button
                  className="chronicle-trigger"
                  type="button"
                  onClick={() =>
                    setOpenMonth((prev) => (prev === item.id ? "" : item.id))
                  }
                >
                  <div>
                    <h3>{item.monthLabel}</h3>
                    <p>{item.note}</p>
                  </div>
                  <div className="chronicle-value">
                    <strong>{renderValue(item.networthLabel)}</strong>
                    <span>{renderValue(item.growthLabel)}</span>
                  </div>
                </button>
                <div className="chronicle-expand">
                  <div className="chronicle-expand-inner">
                    <div className="chronicle-expand-head">
                      <h4>Source Breakdown</h4>
                      <div className="chronicle-expand-actions">
                        <p>{renderCount(item.sources.length)} sources</p>
                        <Link className="chronicle-expand-link" to={`/chronicle/${item.id}`}>
                          Expand
                        </Link>
                      </div>
                    </div>
                    <div className="chronicle-source-list">
                      {item.sources.map((source) => (
                        <div className="chronicle-source-row" key={source.id}>
                          <div>
                            <strong>{source.title}</strong>
                            <span>{source.category}</span>
                          </div>
                          <div className="chronicle-source-amount">
                            <strong>{renderValue(source.amountLabel)}</strong>
                            <div className={`trend-badge ${source.direction}`}>
                              <span>{renderValue(source.movementLabel)}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
