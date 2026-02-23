import { useEffect, useState } from "react";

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
  return date.toLocaleString();
};

const parseApiError = async (response, fallbackMessage) => {
  const contentType = response.headers.get("content-type") || "";
  const raw = await response.text();

  if (raw.includes("/login?error=redirect")) {
    return "Session expired. Please log in again.";
  }

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      return (
        parsed.error ||
        parsed.message ||
        parsed.exception ||
        fallbackMessage
      );
    } catch {
      return raw || fallbackMessage;
    }
  }

  return raw || fallbackMessage;
};

export default function Home({ hideNumbers = false }) {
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

  const fetchNetworth = async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch("/get/networth", {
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
        const message = await parseApiError(
          response,
          "Unable to load net worth."
        );
        throw new Error(message);
      }

      const data = await response.json();
      setNetworth(data.Networth || null);
    } catch (err) {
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
        const response = await fetch("/get/sources", {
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
          const message = await parseApiError(
            response,
            "Unable to load sources."
          );
          throw new Error(message);
        }

        const data = await response.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      } catch (err) {
        setSourcesError(err.message || "Unable to load sources.");
      } finally {
        setSourcesLoading(false);
      }
    };

    fetchSources();
  }, [isLoggedIn]);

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

      const response = await fetch("/add/source", {
        method: "PATCH",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (response.type === "opaqueredirect" || response.status === 302) {
        throw new Error("Session expired. Please log in again.");
      }

      if (!response.ok) {
        const message = await parseApiError(response, "Unable to add source.");
        throw new Error(message);
      }

      setSourceMessage("Source added.");
      setNewSource({ title: "", description: "", amount: "" });

      const refreshed = await fetch("/get/sources", {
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
        `/update/source?sourceId=${encodeURIComponent(editingSource.id)}`,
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
        throw new Error(message);
      }

      setSourceMessage("Source updated.");
      setEditingSource(null);

      const refreshed = await fetch("/get/sources", {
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
        `/delete/source?sourceId=${encodeURIComponent(sourceId)}`,
        {
          method: "DELETE",
          redirect: "manual",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        }
      );

      if (response.type === "opaqueredirect" || response.status === 302) {
        throw new Error("Session expired. Please log in again.");
      }

      if (!response.ok) {
        const message = await parseApiError(
          response,
          `Unable to delete source. (${response.status})`
        );
        throw new Error(message);
      }

      setSourceMessage("Source deleted.");

      const refreshed = await fetch("/get/sources", {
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
      setSourcesError(err.message || "Unable to delete source.");
    } finally {
      setSourceSubmitting(false);
    }
  };

  const total = networth?.totalAmount ?? 0;
  const hasSources = sources.length > 0;
  const renderMoney = (value) => (hideNumbers ? "••••••" : formatMoney(value));
  const renderText = (value) => (hideNumbers ? "••••••" : value);

  return (
    <section className="home">
      <div className="hero">
        <div>
          <p className="eyebrow">Your personal money map</p>
          <h1 className="hero-title">
            {isLoggedIn
              ? "Net worth, reimagined as a living portfolio."
              : "A calmer way to understand your entire financial life."}
          </h1>
          <p className="hero-subtitle">
            {isLoggedIn
              ? "Track every asset and liability in one calm, focused view."
              : "MoneyTree turns accounts, investments, and liabilities into a clean, actionable picture of your net worth."}
          </p>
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
              {networth?.lastUpdated && (
                <span className="pill positive">Updated</span>
              )}
            </div>
            {loading ? (
              <div className="networth-loading">Loading net worth...</div>
            ) : error ? (
              <div className="networth-error">{error}</div>
            ) : (
              <>
                <div className="networth-value">{renderMoney(total)}</div>
                {networth?.lastUpdated && (
                  <p className="networth-updated">
                    Last updated{" "}
                    {renderText(new Date(networth.lastUpdated).toLocaleString())}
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
                    <div className="source-value">
                      {renderMoney(item.amount)}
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
