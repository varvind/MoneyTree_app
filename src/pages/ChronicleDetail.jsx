import { Link, useParams } from "react-router-dom";
import { getMonthById } from "./chronicleSampleData.js";

export default function ChronicleDetail({ hideNumbers = false }) {
  const { monthId } = useParams();
  const month = getMonthById(monthId);
  const renderValue = (value) => (hideNumbers ? "••••••" : value);
  const renderCount = (value) => (hideNumbers ? "••" : value);

  if (!month) {
    return (
      <section className="chronicle-detail">
        <div className="chronicle-panel">
          <h1 className="chronicle-title">Chronicle Detail</h1>
          <p className="chronicle-subtitle">No matching historical month found.</p>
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
            <h1 className="chronicle-title">{month.month}</h1>
            <p className="chronicle-subtitle">{month.note}</p>
          </div>
          <div className="chronicle-value">
            <strong>{renderValue(month.networth)}</strong>
            <span>{renderValue(month.change)}</span>
          </div>
        </div>

        <div className="chronicle-detail-grid">
          <div className="chronicle-detail-stat">
            <span>Total sources</span>
            <strong>{renderCount(month.sources.length)}</strong>
          </div>
          <div className="chronicle-detail-stat">
            <span>Positive movers</span>
            <strong>
              {renderCount(
                month.sources.filter((source) => source.direction === "up").length
              )}
            </strong>
          </div>
          <div className="chronicle-detail-stat">
            <span>Negative movers</span>
            <strong>
              {renderCount(
                month.sources.filter((source) => source.direction === "down").length
              )}
            </strong>
          </div>
        </div>

        <div className="chronicle-source-list detail">
          {month.sources.map((source) => (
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
