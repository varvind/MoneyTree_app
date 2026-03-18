import { Link, useLocation } from "react-router-dom";

const formatMoney = (value, hideNumbers) => {
  if (hideNumbers) return "••••••";
  return Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const formatPercent = (value, hideNumbers) => {
  if (hideNumbers) return "••••";
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
};

export default function SourceHistory({ hideNumbers = false }) {
  const { state } = useLocation();
  const source = state?.source;
  const history = Array.isArray(state?.history) ? state.history : [];

  if (!source || history.length === 0) {
    return (
      <section className="chronicle">
        <div className="chronicle-panel">
          <h1 className="chronicle-title">Source History</h1>
          <p className="chronicle-subtitle">
            No source history preview found. Open this page from a source&apos;s
            history modal.
          </p>
          <Link className="ghost" to="/">
            Back to Home
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="source-history-page">
      <div className="chronicle-panel">
        <div className="chronicle-detail-head">
          <div>
            <p className="eyebrow">Source Timeline</p>
            <h1 className="chronicle-title">{source.title}</h1>
            <p className="chronicle-subtitle">
              Full historical preview for UI testing.
            </p>
          </div>
          <div className="chronicle-value">
            <strong>{formatMoney(source.amount, hideNumbers)}</strong>
            <span>Current month</span>
          </div>
        </div>

        <div className="source-history-list full">
          {history.map((entry, index) => {
            const prevAmount = index === 0 ? entry.amount : history[index - 1].amount;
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
                  <strong>{formatMoney(entry.amount, hideNumbers)}</strong>
                  <span className={`source-history-change ${changeClass}`}>
                    {formatPercent(changePct, hideNumbers)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="source-history-modal-actions">
          <Link
            className="ghost source-backfill-button"
            to="/historical-data"
            state={{ preselectedSource: source }}
          >
            Add historical data
          </Link>
          <Link className="ghost" to="/">
            Back to Home
          </Link>
        </div>
      </div>
    </section>
  );
}
