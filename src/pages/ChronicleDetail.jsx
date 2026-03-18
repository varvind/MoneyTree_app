import { Link, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatPercent = (value) =>
  `${value >= 0 ? "+" : ""}${Number(value || 0).toFixed(1)}%`;

const formatMonth = (month, year) =>
  new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });

export default function ChronicleDetail({ hideNumbers = false }) {
  const { monthId } = useParams();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const renderValue = (value) => (hideNumbers ? "••••••" : value);
  const renderCount = (value) => (hideNumbers ? "••" : value);

  useEffect(() => {
    const fetchHistory = async () => {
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
          throw new Error("Unable to load historical detail.");
        }
        const data = await response.json();
        setHistory(Array.isArray(data.networth_data) ? data.networth_data : []);
      } catch (err) {
        setError(err.message || "Unable to load historical detail.");
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const detail = useMemo(() => {
    const sorted = [...history].sort((a, b) => a.year - b.year || a.month - b.month);
    const index = sorted.findIndex((item) => item.id === monthId);
    if (index === -1) return null;

    const month = sorted[index];
    const previous = sorted[index - 1];
    const previousByFamily = new Map(
      (previous?.sources || []).map((source) => [source.sourceFamilyId || source.id, source.amount])
    );

    const sources = (month.sources || []).map((source) => {
      const familyId = source.sourceFamilyId || source.id;
      const previousAmount = Number(previousByFamily.get(familyId) ?? 0);
      const currentAmount = Number(source.amount ?? 0);
      const movement =
        previousAmount === 0 ? 0 : ((currentAmount - previousAmount) / previousAmount) * 100;
      const direction = movement > 0 ? "up" : movement < 0 ? "down" : "neutral";
      return {
        ...source,
        amountLabel: formatMoney(source.amount),
        movementLabel: formatPercent(movement),
        direction,
        category: source.description?.trim() || "Source"
      };
    });

    return {
      ...month,
      monthLabel: formatMonth(month.month, month.year),
      networthLabel: formatMoney(month.totalAmount),
      growthLabel: formatPercent(month.percentGrowthSinceLastMonth),
      sources
    };
  }, [history, monthId]);

  if (loading) {
    return (
      <section className="chronicle-detail">
        <div className="chronicle-panel">
          <p className="form-message">Loading historical detail...</p>
        </div>
      </section>
    );
  }

  if (error || !detail) {
    return (
      <section className="chronicle-detail">
        <div className="chronicle-panel">
          <h1 className="chronicle-title">Chronicle Detail</h1>
          <p className="chronicle-subtitle">
            {error || "No matching historical month found."}
          </p>
          <Link className="ghost" to="/chronicle">
            Back to Chronicle
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="chronicle-detail">
      <div className="chronicle-panel">
        <div className="chronicle-detail-head">
          <div>
            <p className="eyebrow">Historical detail</p>
            <h1 className="chronicle-title">{detail.monthLabel}</h1>
            <p className="chronicle-subtitle">
              Snapshot with full source breakdown for the selected month.
            </p>
          </div>
          <div className="chronicle-value">
            <strong>{renderValue(detail.networthLabel)}</strong>
            <span>{renderValue(detail.growthLabel)}</span>
          </div>
        </div>

        <div className="chronicle-detail-grid">
          <div className="chronicle-detail-stat">
            <span>Total sources</span>
            <strong>{renderCount(detail.sources.length)}</strong>
          </div>
          <div className="chronicle-detail-stat">
            <span>Positive movers</span>
            <strong>
              {renderCount(detail.sources.filter((source) => source.direction === "up").length)}
            </strong>
          </div>
          <div className="chronicle-detail-stat">
            <span>Negative movers</span>
            <strong>
              {renderCount(detail.sources.filter((source) => source.direction === "down").length)}
            </strong>
          </div>
        </div>

        <div className="chronicle-source-list detail">
          {detail.sources.map((source) => (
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

        <div className="chronicle-detail-actions">
          <Link className="ghost" to="/chronicle">
            Back to Chronicle
          </Link>
        </div>
      </div>
    </section>
  );
}
