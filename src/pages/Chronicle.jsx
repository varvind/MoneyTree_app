import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AUTH_REDIRECT,
  isAuthRedirectResponse,
  parseApiError,
  redirectToLogin
} from "../utils/authSession.js";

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
const formatSignedMoney = (value) => {
  const amount = Number(value || 0);
  const absolute = formatMoney(Math.abs(amount));
  return `${amount >= 0 ? "+" : "-"}${absolute}`;
};

const buildChronicleItems = (history) => {
  const sorted = [...history].sort((a, b) => a.year - b.year || a.month - b.month);

  const withSourceChange = sorted.map((item, index) => {
    const previous = sorted[index - 1];
    const currentByFamily = new Map(
      (item.sources || []).map((source) => [source.sourceFamilyId || source.id, source])
    );
    const previousByFamily = new Map(
      (previous?.sources || []).map((source) => [source.sourceFamilyId || source.id, source])
    );
    const familyIds = new Set([...currentByFamily.keys(), ...previousByFamily.keys()]);

    const sources = [...familyIds].map((familyId) => {
      const currentSource = currentByFamily.get(familyId);
      const previousSource = previousByFamily.get(familyId);
      const previousAmount = Number(previousSource?.amount ?? 0);
      const currentAmount = Number(currentSource?.amount ?? 0);
      const movement =
        previousAmount === 0 ? 0 : ((currentAmount - previousAmount) / previousAmount) * 100;
      const direction = movement > 0 ? "up" : movement < 0 ? "down" : "neutral";
      return {
        ...(currentSource || previousSource || {}),
        id: currentSource?.id || `${item.id}-${familyId}`,
        sourceFamilyId: familyId,
        title: currentSource?.title || previousSource?.title || "Source",
        description: currentSource?.description || previousSource?.description || "",
        amount: currentAmount,
        direction,
        movementLabel: formatPercent(movement),
        amountLabel: formatMoney(currentAmount),
        category:
          (currentSource?.description || previousSource?.description || "").trim() ||
          "Source"
      };
    })
      .sort((a, b) => Number(b.amount ?? 0) - Number(a.amount ?? 0));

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
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openMonth, setOpenMonth] = useState("");
  const [sources, setSources] = useState([]);
  const [showHistoricalForm, setShowHistoricalForm] = useState(false);
  const [openYears, setOpenYears] = useState({});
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
  const handleAuthExpired = () => redirectToLogin(navigate);

  useEffect(() => {
    const fetchHistory = async () => {
      if (!isLoggedIn) return;
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("accessToken");
        const [historyResponse, currentResponse] = await Promise.all([
          fetch(`${API_BASE}/get/networth/history`, {
            method: "GET",
            redirect: "manual",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json"
            }
          }),
          fetch(`${API_BASE}/get/networth`, {
            method: "GET",
            redirect: "manual",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json"
            }
          })
        ]);

        if (isAuthRedirectResponse(historyResponse) || isAuthRedirectResponse(currentResponse)) {
          handleAuthExpired();
          return;
        }
        if (!historyResponse.ok) {
          const message = await parseApiError(historyResponse, "Unable to load historical data.");
          if (message === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(message);
        }
        if (!currentResponse.ok) {
          const message = await parseApiError(currentResponse, "Unable to load current net worth.");
          if (message === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(message);
        }
        const [historyData, currentData] = await Promise.all([
          historyResponse.json(),
          currentResponse.json()
        ]);
        const rows = Array.isArray(historyData.networth_data) ? historyData.networth_data : [];
        const current = currentData?.Networth || null;
        const hasCurrentMonth = rows.some(
          (row) =>
            Number(row.year) === Number(current?.year) &&
            Number(row.month) === Number(current?.month)
        );
        const merged = current && !hasCurrentMonth
          ? [...rows, { ...current, isCurrentMonth: true }]
          : rows.map((row) => ({
              ...row,
              isCurrentMonth:
                Number(row.year) === Number(current?.year) &&
                Number(row.month) === Number(current?.month)
            }));

        setHistory(merged);
        setOpenMonth("");
      } catch (err) {
        if (err.message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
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
          const message = await parseApiError(
            response,
            "Unable to load sources for historical form."
          );
          if (message === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(message);
        }
        const data = await response.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      } catch (err) {
        if (err.message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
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
  const yearGroups = useMemo(() => {
    const grouped = new Map();
    items.forEach((item) => {
      const year = Number(item.year);
      if (!grouped.has(year)) {
        grouped.set(year, []);
      }
      grouped.get(year).push(item);
    });
    return Array.from(grouped.entries()).map(([yearKey, months]) => ({
      year: yearKey,
      months,
      stats: (() => {
        const asc = [...months].sort((a, b) => a.month - b.month);
        const start = Number(asc[0]?.totalAmount ?? 0);
        const end = Number(asc[asc.length - 1]?.totalAmount ?? 0);
        const amountGrowth = end - start;
        const percentGrowth = start === 0 ? 0 : (amountGrowth / start) * 100;
        const direction =
          amountGrowth > 0 ? "up" : amountGrowth < 0 ? "down" : "neutral";
        return {
          start,
          end,
          amountGrowth,
          percentGrowth,
          direction
        };
      })()
    }));
  }, [items]);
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
  const renderPercent = (value) =>
    hideNumbers ? "••••" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;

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

    const entries = selectedSources.map((source) => {
        const raw = amounts[source.id];
        const parsedAmount =
          raw === "" || raw == null ? 0 : Number(String(raw).replaceAll(",", "").trim());
        if (Number.isNaN(parsedAmount)) {
          throw new Error(`Invalid amount for ${source.title}.`);
        }
        const entry = {
          title: source.title,
          amount: parsedAmount,
          sourceFamilyId: (source.sourceFamilyId || source.id || "").trim()
        };
        if ((source.description || "").trim()) {
          entry.description = source.description.trim();
        }
        return entry;
      });

    if (entries.length === 0) {
      setFormError("Pick at least one source.");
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

      if (isAuthRedirectResponse(response)) {
        handleAuthExpired();
        return;
      }
      if (response.status === 0) {
        throw new Error("Request was blocked or redirected before reaching the API.");
      }

      if (!response.ok || backendMessage.toLowerCase().includes("error")) {
        if (backendMessage.includes("error=redirect")) {
          handleAuthExpired();
          return;
        }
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
        const token = localStorage.getItem("accessToken");
        const currentResponse = await fetch(`${API_BASE}/get/networth`, {
          method: "GET",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });
        if (isAuthRedirectResponse(currentResponse)) {
          handleAuthExpired();
          return;
        }
        const currentData = currentResponse.ok ? await currentResponse.json() : null;
        const current = currentData?.Networth || null;
        const hasCurrentMonth = rows.some(
          (row) =>
            Number(row.year) === Number(current?.year) &&
            Number(row.month) === Number(current?.month)
        );
        const merged = current && !hasCurrentMonth
          ? [...rows, { ...current, isCurrentMonth: true }]
          : rows.map((row) => ({
              ...row,
              isCurrentMonth:
                Number(row.year) === Number(current?.year) &&
                Number(row.month) === Number(current?.month)
            }));
        setHistory(merged);
      } else {
        const refreshMessage = await parseApiError(refresh, "Unable to refresh timeline.");
        if (refreshMessage === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
      }
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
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
            <div className="chronicle-panel-header-actions">
              <Link className="ghost" to="/historical-data/bulk">
                Bulk add
              </Link>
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
            {yearGroups.map((group) => (
              <section className="chronicle-year-group" key={group.year}>
                <button
                  className="chronicle-year-trigger"
                  type="button"
                  onClick={() =>
                    setOpenYears((prev) => ({
                      ...prev,
                      [group.year]: !prev[group.year]
                    }))
                  }
                >
                  <div className="chronicle-year-title-wrap">
                    <strong>{group.year}</strong>
                    <span>{openYears[group.year] ? "Hide months" : "Show months"}</span>
                  </div>
                  <div className="chronicle-year-growth">
                    <strong className={`chronicle-year-growth-amount ${group.stats.direction}`}>
                      {renderValue(formatSignedMoney(group.stats.amountGrowth))}
                    </strong>
                    <span className={`trend-badge ${group.stats.direction}`}>
                      {renderPercent(group.stats.percentGrowth)}
                    </span>
                  </div>
                </button>
                {openYears[group.year] && (
                  <div className="chronicle-year-months">
                    {group.months.map((item) => (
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
                            <h3>
                              {item.monthLabel}
                              {item.isCurrentMonth && (
                                <span className="chronicle-current-badge">Current</span>
                              )}
                            </h3>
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
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
