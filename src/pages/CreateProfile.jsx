import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

export default function CreateProfile() {
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: ""
  });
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
      const response = await fetch("/create/user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(formData)
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Profile creation failed.");
      }

      const data = await response.json();
      if (!data.accessToken) {
        throw new Error("No access token returned.");
      }

      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("userFirstName", formData.firstName.trim());
      localStorage.setItem("userEmail", formData.email);
      window.dispatchEvent(new Event("authchange"));
      setSuccess("Profile created. You're signed in.");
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
          <p className="eyebrow">Create profile</p>
          <h1>Create your MoneyTree profile</h1>
          <p className="muted">
            Start tracking your net worth with a new account.
          </p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            First name
            <input
              type="text"
              name="firstName"
              placeholder="Arvind"
              value={formData.firstName}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            Last name
            <input
              type="text"
              name="lastName"
              placeholder="Venkatesan"
              value={formData.lastName}
              onChange={handleChange}
              required
            />
          </label>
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
              placeholder="Create a password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </label>
          {error && <p className="form-message error">{error}</p>}
          {success && <p className="form-message success">{success}</p>}
          <button className="cta" type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create profile"}
          </button>
        </form>
        <div className="auth-footer">
          <span>Already have an account?</span>
          <Link className="ghost" to="/login">
            Back to login
          </Link>
        </div>
      </div>
    </section>
  );
}
