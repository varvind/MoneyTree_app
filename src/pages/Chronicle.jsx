import { useState } from "react";
import { Link } from "react-router-dom";
import { sampleMonths } from "./chronicleSampleData.js";

export default function Chronicle({ hideNumbers = false }) {
  const [openMonth, setOpenMonth] = useState(sampleMonths[0].id);
  const renderValue = (value) => (hideNumbers ? "••••••" : value);
  const renderCount = (value) => (hideNumbers ? "••" : value);

  return (
    <section className="chronicle">
      <div className="chronicle-hero">
        <p className="eyebrow">Historical data</p>
        <h1 className="chronicle-title">MoneyTree Chronicle</h1>
        <p className="chronicle-subtitle">
          A month-by-month timeline of your net worth and source snapshots.
          Backend data hook-up can plug into this view directly.
        </p>
      </div>

      <div className="chronicle-panel">
        <div className="chronicle-panel-header">
          <h2>Net Worth Timeline</h2>
          <p>Preview layout until historical endpoint is connected.</p>
        </div>
        <div className="chronicle-list">
          {sampleMonths.map((item) => (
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
                  <h3>{item.month}</h3>
                  <p>{item.note}</p>
                </div>
                <div className="chronicle-value">
                  <strong>{renderValue(item.networth)}</strong>
                  <span>{renderValue(item.change)}</span>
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
      </div>
    </section>
  );
}
