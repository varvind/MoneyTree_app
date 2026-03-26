import { Routes, Route, Link, NavLink, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import CreateProfile from "./pages/CreateProfile.jsx";
import Chronicle from "./pages/Chronicle.jsx";
import ChronicleDetail from "./pages/ChronicleDetail.jsx";
import SourceHistory from "./pages/SourceHistory.jsx";
import HistoricalDataEntry from "./pages/HistoricalDataEntry.jsx";
import BulkHistoricalEntry from "./pages/BulkHistoricalEntry.jsx";

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(localStorage.getItem("accessToken"))
  );
  const [hideNumbers, setHideNumbers] = useState(
    localStorage.getItem("hideNumbers") === "true"
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const menuRef = useRef(null);

  useEffect(() => {
    const updateAuth = () =>
      setIsLoggedIn(Boolean(localStorage.getItem("accessToken")));
    updateAuth();
    window.addEventListener("storage", updateAuth);
    window.addEventListener("authchange", updateAuth);
    return () => {
      window.removeEventListener("storage", updateAuth);
      window.removeEventListener("authchange", updateAuth);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      window.addEventListener("mousedown", handleClickOutside);
    }
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleSignOut = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("userFirstName");
    localStorage.removeItem("userEmail");
    window.dispatchEvent(new Event("authchange"));
    navigate("/login");
  };

  const toggleHideNumbers = () => {
    setHideNumbers((prev) => {
      const next = !prev;
      localStorage.setItem("hideNumbers", String(next));
      window.dispatchEvent(new Event("privacychange"));
      return next;
    });
  };

  return (
    <div className="app">
      <header className="app-header">
        <Link className="brand" to="/">
          MoneyTree
          <span className="brand-dot" />
        </Link>
        <NavLink
          className={({ isActive }) =>
            `header-link${isActive ? " active" : ""}`
          }
          to="/chronicle"
        >
          Chronicle
        </NavLink>
        <div className="header-actions" ref={menuRef}>
          {!isLoggedIn ? (
            <Link to="/login" className="cta">
              Login
            </Link>
          ) : (
            <>
              <button
                className="privacy-button"
                type="button"
                onClick={toggleHideNumbers}
                title={hideNumbers ? "Show amounts" : "Hide amounts"}
              >
                {hideNumbers ? "Show" : "Hide"}
                <span className="sr-only">
                  {hideNumbers ? "Show numbers" : "Hide numbers"}
                </span>
              </button>
              <button
                className="user-button"
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="user-icon" aria-hidden="true" />
                <span className="sr-only">Open user menu</span>
              </button>
              {menuOpen && (
                <div className="user-menu" role="menu">
                  <button className="user-menu-item" type="button">
                    Update profile
                  </button>
                  <button
                    className="user-menu-item danger"
                    type="button"
                    onClick={handleSignOut}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<Home hideNumbers={hideNumbers} />} />
          <Route
            path="/chronicle"
            element={<Chronicle hideNumbers={hideNumbers} />}
          />
          <Route
            path="/chronicle/:monthId"
            element={<ChronicleDetail hideNumbers={hideNumbers} />}
          />
          <Route
            path="/source-history/:sourceId"
            element={<SourceHistory hideNumbers={hideNumbers} />}
          />
          <Route path="/historical-data" element={<HistoricalDataEntry />} />
          <Route path="/historical-data/bulk" element={<BulkHistoricalEntry />} />
          <Route path="/login" element={<Login />} />
          <Route path="/create-profile" element={<CreateProfile />} />
        </Routes>
      </main>
    </div>
  );
}
