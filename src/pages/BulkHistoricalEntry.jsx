import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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

const monthSerial = (year, month) => Number(year) * 12 + Number(month);
const monthKey = (year, month) => `${year}-${String(month).padStart(2, "0")}`;

const formatMonthLabel = (year, month) =>
  new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric"
  });

const buildRange = (startYear, startMonth, endYear, endMonth, maxYear, maxMonth) => {
  const start = monthSerial(startYear, startMonth);
  const end = monthSerial(endYear, endMonth);
  const max = monthSerial(maxYear, maxMonth);
  if (start > end) return [];

  const rows = [];
  for (let serial = start; serial <= end; serial += 1) {
    if (serial > max) break;
    const year = Math.floor((serial - 1) / 12);
    const month = serial - year * 12;
    rows.push({
      year,
      month,
      key: monthKey(year, month),
      label: formatMonthLabel(year, month)
    });
  }
  return rows;
};

export default function BulkHistoricalEntry() {
  const navigate = useNavigate();
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const latestAllowedMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const latestAllowedYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  const defaultEndMonth = latestAllowedMonth;
  const defaultEndYear = latestAllowedYear;
  const defaultStartSerial = Math.max(monthSerial(defaultEndYear, defaultEndMonth) - 11, 1900 * 12 + 1);
  const defaultStartYear = Math.floor((defaultStartSerial - 1) / 12);
  const defaultStartMonth = defaultStartSerial - defaultStartYear * 12;

  const [sources, setSources] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [startMonth, setStartMonth] = useState(defaultStartMonth);
  const [startYear, setStartYear] = useState(defaultStartYear);
  const [endMonth, setEndMonth] = useState(defaultEndMonth);
  const [endYear, setEndYear] = useState(defaultEndYear);
  const [carryForward, setCarryForward] = useState(true);
  const [selectedSourceIds, setSelectedSourceIds] = useState([]);
  const [months, setMonths] = useState([]);
  const [cells, setCells] = useState({});
  const [columnPasteMode, setColumnPasteMode] = useState({});
  const [columnText, setColumnText] = useState({});
  const handleAuthExpired = () => redirectToLogin(navigate);

  const selectedSources = useMemo(
    () => sources.filter((source) => selectedSourceIds.includes(source.id)),
    [sources, selectedSourceIds]
  );

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("accessToken");
        const [sourcesResp, historyResp] = await Promise.all([
          fetch(`${API_BASE}/get/sources`, {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json"
            }
          }),
          fetch(`${API_BASE}/get/networth/history`, {
            method: "GET",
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
          const historyMessage = await parseApiError(historyResp, "Unable to load history.");
          if (historyMessage === AUTH_REDIRECT) {
            handleAuthExpired();
            return;
          }
          throw new Error(historyMessage);
        }

        const sourcesData = await sourcesResp.json();
        const historyData = await historyResp.json();
        setSources(Array.isArray(sourcesData.sources) ? sourcesData.sources : []);
        setHistory(Array.isArray(historyData.networth_data) ? historyData.networth_data : []);
      } catch (err) {
        if (err.message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        setError(err.message || "Unable to load data.");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const historicalMap = useMemo(() => {
    const map = new Map();
    history.forEach((item) => {
      const key = monthKey(item.year, item.month);
      const familyMap = new Map();
      (item.sources || []).forEach((source) => {
        familyMap.set(source.sourceFamilyId || source.id, Number(source.amount ?? 0));
      });
      map.set(key, familyMap);
    });
    return map;
  }, [history]);

  const toggleSource = (sourceId) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  };

  const selectAllSources = () => {
    setSelectedSourceIds(sources.map((source) => source.id));
  };

  const clearAllSources = () => {
    setSelectedSourceIds([]);
  };

  const generateMatrix = () => {
    setError("");
    setMessage("");
    if (selectedSourceIds.length === 0) {
      setError("Select at least one source.");
      return;
    }
    const range = buildRange(
      startYear,
      startMonth,
      endYear,
      endMonth,
      latestAllowedYear,
      latestAllowedMonth
    );
    if (range.length === 0) {
      setError("Invalid month range.");
      return;
    }

    const initialCells = {};
    const previousValues = {};
    selectedSources.forEach((source) => {
      previousValues[source.id] = "";
    });

    range.forEach((row) => {
      selectedSources.forEach((source) => {
        const familyId = source.sourceFamilyId || source.id;
        const existing = historicalMap.get(row.key)?.get(familyId);
        const key = `${row.key}__${source.id}`;
        if (existing != null) {
          initialCells[key] = String(existing);
          previousValues[source.id] = String(existing);
        } else if (carryForward && previousValues[source.id] !== "") {
          initialCells[key] = previousValues[source.id];
        } else {
          initialCells[key] = "";
        }
      });
    });

    setMonths(range);
    setCells(initialCells);
  };

  const updateCell = (rowKey, sourceId, value) => {
    setCells((prev) => ({ ...prev, [`${rowKey}__${sourceId}`]: value }));
  };

  const toggleColumnPasteMode = (sourceId) => {
    setColumnPasteMode((prev) => {
      const nextEnabled = !prev[sourceId];
      if (nextEnabled) {
        const seeded = months
          .map((row) => cells[`${row.key}__${sourceId}`] ?? "")
          .join("\n");
        setColumnText((textPrev) => ({ ...textPrev, [sourceId]: seeded }));
      }
      return { ...prev, [sourceId]: nextEnabled };
    });
  };

  const handleColumnTextChange = (sourceId, text) => {
    setColumnText((prev) => ({ ...prev, [sourceId]: text }));
    const lines = text.split(/\r?\n/);
    setCells((prev) => {
      const next = { ...prev };
      months.forEach((row, index) => {
        const raw = (lines[index] ?? "").trim();
        const cleaned = raw.replaceAll(",", "").replace("$", "");
        next[`${row.key}__${sourceId}`] = cleaned;
      });
      return next;
    });
  };

  const submitBulk = async () => {
    setError("");
    setMessage("");
    if (months.length === 0) {
      setError("Generate the matrix first.");
      return;
    }
    setSubmitLoading(true);
    try {
      const token = localStorage.getItem("accessToken");
      let successCount = 0;

      for (const row of months) {
        const entries = selectedSources.map((source) => {
          const raw = cells[`${row.key}__${source.id}`];
          const parsedAmount =
            raw === "" || raw == null ? 0 : Number(String(raw).replaceAll(",", "").trim());
          if (Number.isNaN(parsedAmount)) {
            throw new Error(`Invalid amount for ${source.title} in ${row.label}.`);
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

        const response = await fetch(`${API_BASE}/add/networth/history`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            month: row.month,
            year: row.year,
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
        const backendMessage = parsed?.message || parsed?.error || raw || "";

        if (!response.ok || backendMessage.toLowerCase().includes("error")) {
          if (backendMessage.includes("error=redirect")) {
            handleAuthExpired();
            return;
          }
          throw new Error(
            backendMessage || `Failed to save ${row.label} (HTTP ${response.status}).`
          );
        }
        successCount += 1;
      }

      setMessage(`Saved ${successCount} month${successCount === 1 ? "" : "s"} successfully.`);
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
      setError(err.message || "Bulk save failed.");
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <section className="chronicle">
      <div className="chronicle-hero">
        <p className="eyebrow">Bulk Entry</p>
        <h1 className="chronicle-title">Bulk Add Historical Data</h1>
        <p className="chronicle-subtitle">
          Fill multiple months at once using a matrix editor.
        </p>
      </div>

      <div className="chronicle-panel">
        {loading && <p className="form-message">Loading sources and history...</p>}
        {error && <p className="form-message error">{error}</p>}
        {!loading && (
          <div className="bulk-builder">
            <div className="bulk-setup">
              <label>
                Start month
                <select
                  value={startMonth}
                  onChange={(event) => setStartMonth(Number(event.target.value))}
                >
                  {monthOptions.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start year
                <input
                  type="number"
                  min="1900"
                  max={latestAllowedYear}
                  value={startYear}
                  onChange={(event) => setStartYear(Number(event.target.value))}
                />
              </label>
              <label>
                End month
                <select
                  value={endMonth}
                  onChange={(event) => setEndMonth(Number(event.target.value))}
                >
                  {monthOptions.map((item) => (
                    <option
                      key={item.value}
                      value={item.value}
                      disabled={
                        endYear === latestAllowedYear && item.value > latestAllowedMonth
                      }
                    >
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                End year
                <input
                  type="number"
                  min="1900"
                  max={latestAllowedYear}
                  value={endYear}
                  onChange={(event) => setEndYear(Number(event.target.value))}
                />
              </label>
            </div>

            <label className="bulk-checkbox">
              <input
                type="checkbox"
                checked={carryForward}
                onChange={(event) => setCarryForward(event.target.checked)}
              />
              <span>Carry forward previous month values</span>
            </label>

            <div className="historical-source-picker">
              <div className="bulk-source-head">
                <h3>Select sources</h3>
                <div className="bulk-source-actions">
                  <button className="ghost" type="button" onClick={selectAllSources}>
                    Select all
                  </button>
                  <button className="ghost" type="button" onClick={clearAllSources}>
                    Clear
                  </button>
                </div>
              </div>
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

            <div className="historical-actions">
              <button className="ghost" type="button" onClick={generateMatrix}>
                Generate matrix
              </button>
              <Link className="ghost" to="/chronicle">
                Back to Chronicle
              </Link>
            </div>
          </div>
        )}
      </div>

      {months.length > 0 && selectedSources.length > 0 && (
        <div className="chronicle-panel">
          <div className="bulk-matrix-wrap">
            <table className="bulk-matrix">
              <thead>
                <tr>
                  <th>Month</th>
                  {selectedSources.map((source) => (
                    <th key={source.id}>
                      <div className="bulk-column-head">
                        <span>{source.title}</span>
                        <button
                          className="ghost bulk-column-toggle"
                          type="button"
                          onClick={() => toggleColumnPasteMode(source.id)}
                        >
                          {columnPasteMode[source.id] ? "Grid" : "Paste"}
                        </button>
                      </div>
                      {columnPasteMode[source.id] && (
                        <textarea
                          className="bulk-column-textarea"
                          value={columnText[source.id] ?? ""}
                          onChange={(event) =>
                            handleColumnTextChange(source.id, event.target.value)
                          }
                          placeholder="One value per line"
                        />
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {months.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    {selectedSources.map((source) => (
                      <td key={`${row.key}-${source.id}`}>
                        <input
                          type="number"
                          step="0.01"
                          value={cells[`${row.key}__${source.id}`] ?? ""}
                          onChange={(event) =>
                            updateCell(row.key, source.id, event.target.value)
                          }
                          placeholder="0.00"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="historical-actions">
            <button className="cta" type="button" onClick={submitBulk} disabled={submitLoading}>
              {submitLoading ? "Saving..." : "Save all months"}
            </button>
          </div>
          {message && <p className="form-message success">{message}</p>}
          {error && <p className="form-message error">{error}</p>}
        </div>
      )}
    </section>
  );
}
