import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import {
  AUTH_REDIRECT,
  isAuthRedirectResponse,
  parseApiError,
  redirectToLogin
} from "../utils/authSession.js";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

const formatMoney = (value) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatDateTime = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
};

const formatMonthYear = (date) =>
  date.toLocaleString("en-US", { month: "short", year: "numeric" });

const formatTrendLabel = (date, rangeKey) => {
  if (rangeKey === "MAX" || rangeKey === "1Y" || rangeKey === "YTD") {
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const MAX_MODAL_HISTORY_ROWS = 10;
const TREND_RANGES = [
  { key: "1M", label: "1M", points: 16, span: 0.025 },
  { key: "3M", label: "3M", points: 20, span: 0.055 },
  { key: "6M", label: "6M", points: 24, span: 0.09 },
  { key: "1Y", label: "1Y", points: 28, span: 0.15 },
  { key: "YTD", label: "YTD", points: 22, span: 0.11 },
  { key: "MAX", label: "MAX", points: 34, span: 0.35 }
];

const buildSourceHistoryPreview = (amount, totalMonths = 18) => {
  const base = Number(amount) || 0;
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (totalMonths - 1));

  let running = Math.max(base * 0.78, 1);
  const series = Array.from({ length: totalMonths }, (_, index) => {
    const pointDate = new Date(start);
    pointDate.setMonth(start.getMonth() + index);

    const drift = 0.009;
    const volatility = ((index % 7) - 3) * 0.006;
    running = Math.max(running * (1 + drift + volatility), 0.01);

    return {
      id: `${pointDate.toISOString()}-${index}`,
      label: formatMonthYear(pointDate),
      amount: running
    };
  });

  const last = series[series.length - 1]?.amount || 1;
  const scale = last === 0 ? 1 : base / last;

  return series.map((entry) => ({
    ...entry,
    amount: Number((entry.amount * scale).toFixed(2))
  }));
};

const sortHistoryAsc = (items) =>
  [...items].sort(
    (a, b) => a.year - b.year || a.month - b.month
  );

const toMonthSerial = (year, month) => Number(year) * 12 + Number(month);

const normalizeHistoryRows = (rows, currentNetworth) => {
  const normalized = (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      id: row.id,
      year: Number(row.year),
      month: Number(row.month),
      totalAmount: Number(
        row.totalAmount ??
          row.total_amount ??
          row.networth?.totalAmount ??
          row.Networth?.totalAmount ??
          0
      )
    }))
    .filter(
      (row) =>
        Number.isFinite(row.year) &&
        Number.isFinite(row.month) &&
        row.month >= 1 &&
        row.month <= 12
    );

  if (currentNetworth?.year && currentNetworth?.month) {
    const exists = normalized.some(
      (row) =>
        row.year === Number(currentNetworth.year) &&
        row.month === Number(currentNetworth.month)
    );
    if (!exists) {
      normalized.push({
        id: currentNetworth.id || "current",
        year: Number(currentNetworth.year),
        month: Number(currentNetworth.month),
        totalAmount: Number(currentNetworth.totalAmount ?? 0)
      });
    }
  }

  const byMonth = new Map();
  normalized.forEach((row) => {
    byMonth.set(`${row.year}-${row.month}`, row);
  });

  return [...byMonth.values()];
};

const buildNetworthTrendData = (history, rangeKey, fallbackPoint) => {
  const sorted = sortHistoryAsc(history);
  if (sorted.length === 0) {
    return [fallbackPoint, fallbackPoint];
  }

  const latest = sorted[sorted.length - 1];
  const latestSerial = toMonthSerial(latest.year, latest.month);
  const currentYear = Number(latest.year);
  let filtered = sorted;
  if (rangeKey === "1M") {
    filtered = sorted.filter(
      (item) => toMonthSerial(item.year, item.month) >= latestSerial - 1
    );
  }
  if (rangeKey === "3M") {
    filtered = sorted.filter(
      (item) => toMonthSerial(item.year, item.month) >= latestSerial - 3
    );
  }
  if (rangeKey === "6M") {
    filtered = sorted.filter(
      (item) => toMonthSerial(item.year, item.month) >= latestSerial - 6
    );
  }
  if (rangeKey === "1Y") {
    filtered = sorted.filter(
      (item) => toMonthSerial(item.year, item.month) >= latestSerial - 12
    );
  }
  if (rangeKey === "YTD") {
    filtered = sorted.filter((item) => Number(item.year) === currentYear);
    if (filtered.length === 0) filtered = sorted.slice(-1);
  }
  if (filtered.length === 1 && sorted.length > 1) {
    filtered = sorted.slice(-2);
  }

  const points = filtered.map((item) => ({
    value: Number(item.totalAmount ?? 0),
    label: formatTrendLabel(
      new Date(Number(item.year), Number(item.month) - 1, 1),
      rangeKey
    )
  }));

  if (points.length === 1) {
    return [points[0], points[0]];
  }

  return points;
};

const buildSmoothPath = (points) => {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] || points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
};

export default function Home({ hideNumbers = false }) {
  const navigate = useNavigate();
  const isLoggedIn = Boolean(localStorage.getItem("accessToken"));
  const [networth, setNetworth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sources, setSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesError, setSourcesError] = useState("");
  const [showAddSource, setShowAddSource] = useState(false);
  const [editingSource, setEditingSource] = useState(null);
  const [newSource, setNewSource] = useState({
    title: "",
    description: "",
    amount: ""
  });
  const [sourceSubmitting, setSourceSubmitting] = useState(false);
  const [sourceMessage, setSourceMessage] = useState("");
  const [historySource, setHistorySource] = useState(null);
  const [trendRange, setTrendRange] = useState("6M");
  const [hoveredTrendIndex, setHoveredTrendIndex] = useState(null);
  const [networthHistory, setNetworthHistory] = useState([]);
  const [firstName, setFirstName] = useState(
    localStorage.getItem("userFirstName") || ""
  );
  const handleAuthExpired = () => {
    redirectToLogin(navigate);
  };

  const fetchNetworth = async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch(`${API_BASE}/get/networth`, {
        method: "GET",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });

      if (isAuthRedirectResponse(response)) {
        handleAuthExpired();
        return;
      }

      if (!response.ok) {
        const message = await parseApiError(
          response,
          "Unable to load net worth."
        );
        if (message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        throw new Error(message);
      }

      const data = await response.json();
      setNetworth(data.Networth || null);
      setNetworthHistory((prev) =>
        normalizeHistoryRows(prev, data.Networth || null)
      );
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
      setError(err.message || "Unable to load net worth.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNetworth();
  }, [isLoggedIn]);

  useEffect(() => {
    const fetchSources = async () => {
      if (!isLoggedIn) return;
      setSourcesLoading(true);
      setSourcesError("");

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

        if (isAuthRedirectResponse(response)) {
          handleAuthExpired();
          return;
        }

        if (!response.ok) {
          const message = await parseApiError(
            response,
            "Unable to load sources."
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
        setSourcesError(err.message || "Unable to load sources.");
      } finally {
        setSourcesLoading(false);
      }
    };

    fetchSources();
  }, [isLoggedIn]);

  useEffect(() => {
    const fetchUser = async () => {
      if (!isLoggedIn) return;
      try {
        const token = localStorage.getItem("accessToken");
        const response = await fetch(`${API_BASE}/get/user`, {
          method: "GET",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });
        if (isAuthRedirectResponse(response)) {
          handleAuthExpired();
          return;
        }
        if (!response.ok) return;
        const data = await response.json();
        const resolvedFirstName =
          data?.firstName ||
          data?.user?.firstName ||
          data?.User?.firstName ||
          "";
        if ((resolvedFirstName || "").trim()) {
          const name = resolvedFirstName.trim();
          setFirstName(name);
          localStorage.setItem("userFirstName", name);
        }
      } catch {
        // no-op: greeting can fallback safely
      }
    };
    fetchUser();
  }, [isLoggedIn]);

  useEffect(() => {
    const fetchNetworthHistory = async () => {
      if (!isLoggedIn) return;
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

        if (isAuthRedirectResponse(response)) {
          handleAuthExpired();
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load net worth history.");
        }

        const data = await response.json();
        setNetworthHistory(
          normalizeHistoryRows(
            Array.isArray(data.networth_data) ? data.networth_data : [],
            networth
          )
        );
      } catch {
        setNetworthHistory([]);
      }
    };

    fetchNetworthHistory();
  }, [isLoggedIn, networth]);

  const handleSourceChange = (event) => {
    const { name, value } = event.target;
    setNewSource((prev) => ({ ...prev, [name]: value }));
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditingSource((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddSource = async (event) => {
    event.preventDefault();
    setSourceMessage("");
    setSourcesError("");
    setSourceSubmitting(true);

    try {
      const token = localStorage.getItem("accessToken");
      const payload = {
        title: newSource.title.trim(),
        amount: Number(newSource.amount)
      };
      if (newSource.description.trim()) {
        payload.description = newSource.description.trim();
      }

      const response = await fetch(`${API_BASE}/add/source`, {
        method: "PATCH",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (isAuthRedirectResponse(response)) {
        handleAuthExpired();
        return;
      }

      if (!response.ok) {
        const message = await parseApiError(response, "Unable to add source.");
        if (message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        throw new Error(message);
      }

      setSourceMessage("Source added.");
      setNewSource({ title: "", description: "", amount: "" });

      const refreshed = await fetch(`${API_BASE}/get/sources`, {
        method: "GET",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });
      if (refreshed.ok) {
        const data = await refreshed.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      }

      await fetchNetworth();
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
      setSourcesError(err.message || "Unable to add source.");
    } finally {
      setSourceSubmitting(false);
    }
  };

  const handleEditSource = async (event) => {
    event.preventDefault();
    if (!editingSource) return;
    setSourceMessage("");
    setSourcesError("");
    setSourceSubmitting(true);

    try {
      const token = localStorage.getItem("accessToken");
      const payload = {
        title: editingSource.title.trim(),
        amount: Number(editingSource.amount)
      };
      if ((editingSource.description || "").trim()) {
        payload.description = editingSource.description.trim();
      }

      const response = await fetch(
        `${API_BASE}/update/source?sourceId=${encodeURIComponent(editingSource.id)}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify(payload)
        }
      );

      if (!response.ok) {
        const message = await parseApiError(
          response,
          `Unable to update source. (${response.status})`
        );
        if (message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        throw new Error(message);
      }

      setSourceMessage("Source updated.");
      setEditingSource(null);

      const refreshed = await fetch(`${API_BASE}/get/sources`, {
        method: "GET",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });
      if (refreshed.ok) {
        const data = await refreshed.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      }

      await fetchNetworth();
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
      setSourcesError(err.message || "Unable to update source.");
    } finally {
      setSourceSubmitting(false);
    }
  };

  const handleDeleteSource = async (sourceId) => {
    setSourcesError("");
    setSourceMessage("");
    setSourceSubmitting(true);

    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch(
        `${API_BASE}/delete/source?sourceId=${encodeURIComponent(sourceId)}`,
        {
          method: "DELETE",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        }
      );

      if (isAuthRedirectResponse(response)) {
        handleAuthExpired();
        return;
      }

      if (!response.ok) {
        const message = await parseApiError(
          response,
          `Unable to delete source. (${response.status})`
        );
        if (message === AUTH_REDIRECT) {
          handleAuthExpired();
          return;
        }
        throw new Error(message);
      }

      setSourceMessage("Source deleted.");

      const refreshed = await fetch(`${API_BASE}/get/sources`, {
        method: "GET",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        }
      });
      if (refreshed.ok) {
        const data = await refreshed.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      }

      await fetchNetworth();
    } catch (err) {
      if (err.message === AUTH_REDIRECT) {
        handleAuthExpired();
        return;
      }
      setSourcesError(err.message || "Unable to delete source.");
    } finally {
      setSourceSubmitting(false);
    }
  };

  const total = networth?.totalAmount ?? 0;
  const hasSources = sources.length > 0;
  const displayName = firstName.trim() || "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const renderMoney = (value) => (hideNumbers ? "••••••" : formatMoney(value));
  const renderText = (value) => (hideNumbers ? "••••••" : value);
  const renderPercent = (value) =>
    hideNumbers ? "••••" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
  const growthPercent = Number(networth?.percentGrowthSinceLastMonth ?? 0);
  const growthClass =
    growthPercent > 0 ? "up" : growthPercent < 0 ? "down" : "neutral";
  const historyPreview = useMemo(
    () => (historySource ? buildSourceHistoryPreview(historySource.amount) : []),
    [historySource]
  );
  const fallbackTrendPoint = useMemo(
    () => ({
      value: Number(total || 0),
      label: formatTrendLabel(
        new Date(
          Number(networth?.year || new Date().getFullYear()),
          Math.max(0, Number(networth?.month || new Date().getMonth() + 1) - 1),
          1
        ),
        trendRange
      )
    }),
    [total, networth?.year, networth?.month, trendRange]
  );
  const trendValues = useMemo(
    () => buildNetworthTrendData(networthHistory, trendRange, fallbackTrendPoint),
    [networthHistory, trendRange, fallbackTrendPoint]
  );
  useEffect(() => {
    setHoveredTrendIndex(null);
  }, [trendRange, total]);
  const trendStats = useMemo(() => {
    const start = trendValues[0]?.value ?? total;
    const end = trendValues[trendValues.length - 1]?.value ?? total;
    const changeAmount = end - start;
    const changePercent = start === 0 ? 0 : (changeAmount / start) * 100;
    return { start, end, changeAmount, changePercent };
  }, [trendValues, total]);
  const trendMin = Math.min(...trendValues.map((entry) => entry.value));
  const trendMax = Math.max(...trendValues.map((entry) => entry.value));
  const trendSpan = Math.max(trendMax - trendMin, 1);
  const chartWidth = 100;
  const chartHeight = 40;
  const trendPoints = trendValues.map((entry, index) => {
    const x =
      trendValues.length === 1 ? 0 : (index / (trendValues.length - 1)) * chartWidth;
    const y = chartHeight - ((entry.value - trendMin) / trendSpan) * chartHeight;
    return { ...entry, x, y };
  });
  const trendPath = buildSmoothPath(trendPoints);
  const trendAreaPath = `${trendPath} L ${chartWidth} ${chartHeight} L 0 ${chartHeight} Z`;
  const hoveredPoint = hoveredTrendIndex == null ? null : trendPoints[hoveredTrendIndex];
  const hoveredChange = useMemo(() => {
    if (hoveredTrendIndex == null || hoveredTrendIndex <= 0) return 0;
    const current = trendPoints[hoveredTrendIndex]?.value || 0;
    const previous = trendPoints[hoveredTrendIndex - 1]?.value || 0;
    if (previous === 0) return 0;
    return ((current - previous) / previous) * 100;
  }, [hoveredTrendIndex, trendPoints]);

  return (
    <section className="home">
      <div className="hero">
        <div>
          <p className="eyebrow">Your personal money map</p>
          {isLoggedIn ? (
            <>
              <h1 className="hero-title">{`${greeting}, ${displayName}`}</h1>
              <section
                className={`trend-card trend-card-inline ${hideNumbers ? "is-hidden" : ""}`}
              >
                <div className="trend-card-head">
                  <div>
                    <h2>Net Worth Trend</h2>
                    <p>Time range preview for your dashboard chart.</p>
                  </div>
                  <div className="trend-range-tabs">
                    {TREND_RANGES.map((range) => (
                      <button
                        key={range.key}
                        type="button"
                        className={`trend-range-tab ${trendRange === range.key ? "active" : ""}`}
                        onClick={() => setTrendRange(range.key)}
                      >
                        {range.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="trend-chart-wrap">
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="trend-chart"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <defs>
                      <linearGradient id="trendFill" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="rgba(31, 139, 76, 0.26)" />
                        <stop offset="100%" stopColor="rgba(31, 139, 76, 0.02)" />
                      </linearGradient>
                    </defs>
                    <path d={trendAreaPath} fill="url(#trendFill)" />
                    <path
                      d={trendPath}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {trendPoints.map((point, index) => (
                      <circle
                        key={`${point.label}-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r="0.9"
                        className={`trend-point ${hoveredTrendIndex === index ? "active" : ""}`}
                        onMouseEnter={() => setHoveredTrendIndex(index)}
                        onMouseLeave={() => setHoveredTrendIndex(null)}
                        onFocus={() => setHoveredTrendIndex(index)}
                        onBlur={() => setHoveredTrendIndex(null)}
                        tabIndex={0}
                      />
                    ))}
                  </svg>
                  {hoveredPoint && (
                    <div
                      className="trend-tooltip"
                      style={{
                        left: `calc(${hoveredPoint.x}% - 48px)`,
                        top: `calc(${(hoveredPoint.y / chartHeight) * 100}% - 64px)`
                      }}
                    >
                      <span>{hoveredPoint.label}</span>
                      <strong>{renderMoney(hoveredPoint.value)}</strong>
                      <em
                        className={
                          hoveredChange > 0
                            ? "up"
                            : hoveredChange < 0
                              ? "down"
                              : "neutral"
                        }
                      >
                        {renderPercent(hoveredChange)}
                      </em>
                    </div>
                  )}
                </div>
                <div className="trend-stats">
                  <div>
                    <span>Start</span>
                    <strong>{renderMoney(trendStats.start)}</strong>
                  </div>
                  <div>
                    <span>End</span>
                    <strong>{renderMoney(trendStats.end)}</strong>
                  </div>
                  <div>
                    <span>Change</span>
                    <strong
                      className={`trend-value ${
                        trendStats.changePercent > 0
                          ? "up"
                          : trendStats.changePercent < 0
                            ? "down"
                            : "neutral"
                      }`}
                    >
                      {hideNumbers
                        ? "••••••"
                        : `${trendStats.changeAmount >= 0 ? "+" : ""}${formatMoney(
                            Math.abs(trendStats.changeAmount)
                          )} (${trendStats.changePercent >= 0 ? "+" : ""}${trendStats.changePercent.toFixed(1)}%)`}
                    </strong>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <>
              <h1 className="hero-title">
                A calmer way to understand your entire financial life.
              </h1>
              <p className="hero-subtitle">
                MoneyTree turns accounts, investments, and liabilities into a
                clean, actionable picture of your net worth.
              </p>
            </>
          )}
          {!isLoggedIn && (
            <div className="hero-description">
              <p>
                See how every account contributes to your total net worth, spot
                trends early, and make confident decisions with a dashboard that
                stays focused on what matters.
              </p>
              <p>
                Connect your sources, watch the story unfold, and keep your
                financial progress organized in one sleek home base.
              </p>
            </div>
          )}
        </div>
        {isLoggedIn && (
          <div className="networth-card">
            <div className="networth-header">
              <span>Net Worth</span>
            </div>
            {loading ? (
              <div className="networth-loading">Loading net worth...</div>
            ) : error ? (
              <div className="networth-error">{error}</div>
            ) : (
              <>
                <div className="networth-value">{renderMoney(total)}</div>
                <p className={`networth-growth ${growthClass}`}>
                  {hideNumbers
                    ? "••••"
                    : `${growthPercent >= 0 ? "+" : ""}${growthPercent.toFixed(1)}%`}{" "}
                  since last month
                </p>
                {networth?.lastUpdated && (
                  <p className="networth-updated">
                    Last updated{" "}
                    {renderText(formatDateTime(networth.lastUpdated))}
                  </p>
                )}
                <div className="networth-ring">
                  <div className="ring-core">
                    <span>Month</span>
                    <strong>
                      {hideNumbers ? "••/••••" : `${networth?.month}/${networth?.year}`}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {!isLoggedIn && (
        <div className="preview">
          <div className="sources-header">
            <div>
              <h2>Preview the experience</h2>
              <p>Swipe through the MoneyTree view you will unlock.</p>
            </div>
          </div>
          <div className="preview-strip">
            {[
              { title: "Net worth pulse", accent: "green" },
              { title: "Account clarity", accent: "teal" },
              { title: "Goals & milestones", accent: "gold" },
              { title: "Monthly momentum", accent: "blue" }
            ].map((item) => (
              <div className={`preview-card ${item.accent}`} key={item.title}>
                <div className="preview-header">
                  <span>{item.title}</span>
                  <span className="preview-chip">MoneyTree</span>
                </div>
                <div className="preview-screen">
                  <div className="preview-line wide" />
                  <div className="preview-line" />
                  <div className="preview-line short" />
                  <div className="preview-chart" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isLoggedIn ? (
        <div className="sources">
          <div className="sources-header">
            <div>
              <h2>Sources of net worth</h2>
              <p>Neatly organized, with the story behind every number.</p>
            </div>
            <button
              className="ghost"
              type="button"
              onClick={() => setShowAddSource((prev) => !prev)}
            >
              {showAddSource ? "Close" : "Add account"}
            </button>
          </div>
          {showAddSource && (
            <form className="source-form" onSubmit={handleAddSource}>
              <label>
                Title
                <input
                  type="text"
                  name="title"
                  value={newSource.title}
                  onChange={handleSourceChange}
                  placeholder="Capital One Savings - Emergency"
                  required
                />
              </label>
              <label>
                Description (optional)
                <input
                  type="text"
                  name="description"
                  value={newSource.description}
                  onChange={handleSourceChange}
                  placeholder="Emergency Fund"
                />
              </label>
              <label>
                Amount
                <input
                  type="number"
                  name="amount"
                  value={newSource.amount}
                  onChange={handleSourceChange}
                  placeholder="10000"
                  step="0.01"
                  required
                />
              </label>
              <div className="source-form-actions">
                <button className="cta" type="submit" disabled={sourceSubmitting}>
                  {sourceSubmitting ? "Saving..." : "Save source"}
                </button>
                {sourceMessage && (
                  <span className="form-message success">{sourceMessage}</span>
                )}
                {sourcesError && (
                  <span className="form-message error">{sourcesError}</span>
                )}
              </div>
            </form>
          )}
          {editingSource && (
            <div className="modal-backdrop">
              <div className="modal">
                <div className="modal-header">
                  <h3>Edit source</h3>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setEditingSource(null)}
                  >
                    Close
                  </button>
                </div>
                <form className="source-form" onSubmit={handleEditSource}>
                  <label>
                    Title
                    <input
                      type="text"
                      name="title"
                      value={editingSource.title}
                      onChange={handleEditChange}
                      required
                    />
                  </label>
                  <label>
                    Description (optional)
                    <input
                      type="text"
                      name="description"
                      value={editingSource.description || ""}
                      onChange={handleEditChange}
                      placeholder="Emergency Fund"
                    />
                  </label>
                  <label>
                    Amount
                    <input
                      type="number"
                      name="amount"
                      value={editingSource.amount}
                      onChange={handleEditChange}
                      step="0.01"
                      required
                    />
                  </label>
                  <div className="source-form-actions">
                    <button
                      className="cta"
                      type="submit"
                      disabled={sourceSubmitting}
                    >
                      {sourceSubmitting ? "Saving..." : "Save changes"}
                    </button>
                    {sourcesError && (
                      <span className="form-message error">{sourcesError}</span>
                    )}
                  </div>
                </form>
              </div>
            </div>
          )}
          {sourcesLoading && (
            <p className="form-message">Loading sources...</p>
          )}
          {sourcesError && !showAddSource && (
            <p className="form-message error">{sourcesError}</p>
          )}
          {!sourcesLoading && !hasSources && !showAddSource ? (
            <div className="empty-state">
              <p>No sources yet.</p>
              <button
                className="cta"
                type="button"
                onClick={() => setShowAddSource(true)}
              >
                Add your first source
              </button>
            </div>
          ) : (
            <div className="sources-grid">
              {sources.map((item) => (
                <div className="source-card" key={item.id ?? item.title}>
                  <div>
                    <h3>{item.title}</h3>
                    {item.description ? (
                      <p className="source-description">{item.description}</p>
                    ) : null}
                  </div>
                  <div className="source-footer">
                    <div>
                      <div className="source-value">{renderMoney(item.amount)}</div>
                      <div
                        className={`trend-badge source-change-badge ${
                          Number(item.percentGrowthSinceLastMonth ?? 0) > 0
                            ? "up"
                            : Number(item.percentGrowthSinceLastMonth ?? 0) < 0
                              ? "down"
                              : "neutral"
                        }`}
                      >
                        <span>
                          {hideNumbers
                            ? "••••"
                            : `${Number(item.percentGrowthSinceLastMonth ?? 0) >= 0 ? "+" : ""}${Number(
                                item.percentGrowthSinceLastMonth ?? 0
                              ).toFixed(1)}%`}
                        </span>
                      </div>
                    </div>
                    <div className="source-controls">
                      <div className="source-buttons">
                        <button
                          type="button"
                          className="ghost"
                          onClick={() =>
                            setEditingSource({
                              id: item.id,
                              title: item.title,
                              description: item.description || "",
                              amount: item.amount
                            })
                          }
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="ghost danger"
                          onClick={() => handleDeleteSource(item.id)}
                          disabled={sourceSubmitting}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="ghost source-history-toggle"
                          onClick={() => setHistorySource(item)}
                        >
                          History
                        </button>
                      </div>
                      <div className="source-meta">
                        <span>
                          Created:{" "}
                          <span className="source-meta-value">
                            {formatDateTime(item.created)}
                          </span>
                        </span>
                        <span>
                          Updated:{" "}
                          <span className="source-meta-value">
                            {formatDateTime(item.lastUpdated)}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {historySource && (
            <div className="modal-backdrop">
                <div className="modal history-modal">
                <div className="modal-header">
                  <h3>{historySource.title} history</h3>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setHistorySource(null)}
                  >
                    Close
                  </button>
                </div>
                <div className="source-history-head">
                  <h4>History preview</h4>
                  <button
                    type="button"
                    className="ghost source-backfill-button"
                    onClick={() =>
                      setSourceMessage(
                        `Backfill UI preview ready for ${historySource.title}.`
                      )
                    }
                  >
                    Backfill historical data
                  </button>
                </div>
                <p className="source-history-note">
                  UI preview only. Backend endpoint can plug into this section.
                </p>
                <div className="source-history-list">
                  {historyPreview.slice(0, MAX_MODAL_HISTORY_ROWS).map(
                    (entry, index, arr) => {
                      const prevAmount =
                        index === 0 ? entry.amount : arr[index - 1].amount;
                      const changePct =
                        index === 0 || prevAmount === 0
                          ? 0
                          : ((entry.amount - prevAmount) / prevAmount) * 100;
                      const changeClass =
                        changePct > 0 ? "up" : changePct < 0 ? "down" : "neutral";

                      return (
                        <div className="source-history-row" key={entry.id}>
                          <span>{entry.label}</span>
                          <div className="source-history-values">
                            <strong>{renderMoney(entry.amount)}</strong>
                            <span className={`source-history-change ${changeClass}`}>
                              {renderPercent(changePct)}
                            </span>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
                {historyPreview.length > MAX_MODAL_HISTORY_ROWS && (
                  <div className="source-history-modal-actions">
                    <Link
                      className="ghost"
                      to={`/source-history/${encodeURIComponent(
                        historySource.id ?? historySource.title
                      )}`}
                      state={{ source: historySource, history: historyPreview }}
                    >
                      View all history
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="sources">
          <div className="sources-header">
            <div>
              <h2>Why MoneyTree?</h2>
              <p>Modern, focused, and built for personal clarity.</p>
            </div>
          </div>
          <div className="sources-grid">
            {[
              {
                title: "One view, every account",
                description:
                  "Bring checking, investments, and loans into a single net worth story."
              },
              {
                title: "Beautifully organized",
                description:
                  "A sleek, minimal layout that keeps your progress easy to scan."
              },
              {
                title: "Momentum you can feel",
                description:
                  "Watch your net worth trend over time and celebrate the gains."
              }
            ].map((item) => (
              <div className="source-card" key={item.title}>
                <div>
                  <h3>{item.title}</h3>
                  <p className="source-description">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
