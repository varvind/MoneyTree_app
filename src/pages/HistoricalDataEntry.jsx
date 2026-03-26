import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AUTH_REDIRECT,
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

export default function HistoricalDataEntry() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const preselectedSource = state?.preselectedSource || null;
  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentYear = today.getFullYear();
  const latestAllowedMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const latestAllowedYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  const [month, setMonth] = useState(latestAllowedMonth);
  const [year, setYear] = useState(latestAllowedYear);
  const [sources, setSources] = useState([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState([]);
  const [amounts, setAmounts] = useState({});
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const handleAuthExpired = () => redirectToLogin(navigate);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("accessToken");
        const [sourcesResp, historyResp] = await Promise.all([
          fetch(`${API_BASE}/get/sources`, {
            method: "GET",
            redirect: "manual",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json"
            }
          }),
          fetch(`${API_BASE}/get/networth/history`, {
            method: "GET",
            redirect: "manual",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json"
            }
          })
        ]);

        if (!sourcesResp.ok) {
          const sourceMessage = await parseApiError(sourcesResp, "Unable to load sources.");
          if (sourceMessage === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(sourceMessage);
        }
        if (!historyResp.ok) {
          const historyMessage = await parseApiError(
            historyResp,
            "Unable to load historical timeline."
          );
          if (historyMessage === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(
            historyMessage
          );
        }

        const sourcesData = await sourcesResp.json();
        const historyData = await historyResp.json();

        const sourceList = Array.isArray(sourcesData.sources) ? sourcesData.sources : [];
        const historyList = Array.isArray(historyData.networth_data)
          ? historyData.networth_data
          : [];

        setSources(sourceList);
        setHistory(historyList);

        if (preselectedSource?.id) {
          setSelectedSourceIds([preselectedSource.id]);
          setAmounts((prev) => ({ ...prev, [preselectedSource.id]: "" }));
        }
      } catch (err) {
        if (err.message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        setError(err.message || "Unable to load form data.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [preselectedSource?.id]);

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => a.year - b.year || a.month - b.month),
    [history]
  );

  const lastHistoricalMonth = sortedHistory[sortedHistory.length - 1];
  const guidance = lastHistoricalMonth
    ? `Last saved month is ${monthOptions.find((m) => m.value === lastHistoricalMonth.month)?.label || lastHistoricalMonth.month} ${lastHistoricalMonth.year}. You can backfill in any order.`
    : "No historical months yet. Start anywhere and add older months over time.";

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

  useEffect(() => {
    if (year === latestAllowedYear && month > latestAllowedMonth) {
      setMonth(latestAllowedMonth);
    }
  }, [year, month, latestAllowedMonth, latestAllowedYear]);

  const payloadPreview = useMemo(() => {
    return {
      month: Number(month),
      year: Number(year),
      entries: selectedSources
        .filter((source) => amounts[source.id] !== "" && !Number.isNaN(Number(amounts[source.id])))
        .map((source) => ({
          sourceId: source.id,
          sourceFamilyId: source.sourceFamilyId || null,
          title: source.title,
          amount: Number(amounts[source.id])
        }))
    };
  }, [month, year, selectedSources, amounts]);

  const toggleSource = (sourceId) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  };

  const handleAmountChange = (sourceId, value) => {
    setAmounts((prev) => ({ ...prev, [sourceId]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (
      year > latestAllowedYear ||
      (year === latestAllowedYear && month > latestAllowedMonth)
    ) {
      setError("Current/future month is not allowed. Edit current month on Home.");
      return;
    }
    setError("");
    setMessage("Historical form UI is ready. Hook this payload to your backend endpoint.");
  };

  return (
    <section className="chronicle">
      <div className="chronicle-hero">
        <p className="eyebrow">Historical Entry</p>
        <h1 className="chronicle-title">Add Historical Data</h1>
        <p className="chronicle-subtitle">{guidance}</p>
      </div>

      <div className="chronicle-panel">
        {loading && <p className="form-message">Loading form data...</p>}
        {error && <p className="form-message error">{error}</p>}
        {!loading && !error && (
          <form className="historical-builder" onSubmit={handleSubmit}>
            <div className="historical-meta">
              <label>
                Month
                <select value={month} onChange={(event) => setMonth(Number(event.target.value))}>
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
              <h3>Select sources to backfill</h3>
              <p>Pick one or more sources already on your profile.</p>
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
              <h3>Enter monthly amounts</h3>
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
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="historical-actions">
              <button className="cta" type="submit">
                Save historical month
              </button>
              <Link className="ghost" to="/chronicle">
                Back to Chronicle
              </Link>
            </div>
            {message && <p className="form-message success">{message}</p>}
          </form>
        )}
      </div>

      <div className="chronicle-panel">
        <h3>Backend Payload Preview</h3>
        <p className="chronicle-subtitle">
          Use this shape to design your endpoint contract.
        </p>
        <pre className="payload-preview">{JSON.stringify(payloadPreview, null, 2)}</pre>
      </div>
    </section>
  );
}
