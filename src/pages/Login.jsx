import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const initialState = {
  email: "",
  password: ""
};

export default function Login() {
  const [formData, setFormData] = useState(initialState);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const navigate = useNavigate();

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await fetch("/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(formData)
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Login failed.");
      }

      const data = await response.json();
      if (!data.accessToken) {
        throw new Error("No access token returned.");
      }

      localStorage.setItem("accessToken", data.accessToken);
      if ((data.firstName || "").trim()) {
        localStorage.setItem("userFirstName", data.firstName.trim());
      }
      localStorage.setItem("userEmail", data.email || formData.email);
      window.dispatchEvent(new Event("authchange"));
      setSuccess("Logged in. Token stored.");
      setFormData(initialState);
      setTimeout(() => navigate("/"), 600);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="auth">
      <div className="auth-panel">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1>Login to MoneyTree</h1>
          <p className="muted">
            Sign in to continue tracking your net worth journey.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </label>
          {error && <p className="form-message error">{error}</p>}
          {success && <p className="form-message success">{success}</p>}
          <button className="cta" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>

        <div className="auth-footer">
          <span>New here?</span>
          <Link className="ghost" to="/create-profile">
            Create profile
          </Link>
        </div>
      </div>
    </section>
  );
}
