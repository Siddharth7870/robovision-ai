
import { useState } from "react";
import "./Auth.css";

const API_URL = "http://127.0.0.1:8000";

function Auth({ onLogin }) {
  const [resetToken, setResetToken] = useState(
    () => new URLSearchParams(window.location.search).get("reset_token") || ""
  );

  const [mode, setMode] = useState(() =>
    new URLSearchParams(window.location.search).has("reset_token")
      ? "reset"
      : "login"
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function changeMode(newMode) {
    setMode(newMode);
    setError("");
    setSuccess("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (mode === "reset" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      let endpoint = "";
      let body = {};

      if (mode === "signup") {
        endpoint = "/auth/signup";
        body = {
          name: name.trim(),
          email: email.trim(),
          password
        };
      } else if (mode === "login") {
        endpoint = "/auth/login";
        body = {
          email: email.trim(),
          password
        };
      } else if (mode === "forgot") {
        endpoint = "/auth/forgot-password";
        body = {
          email: email.trim()
        };
      } else if (mode === "reset") {
        endpoint = "/auth/reset-password";
        body = {
          token: resetToken,
          new_password: password
        };
      }

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Request failed.");
      }

      if (mode === "signup") {
        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setSuccess("Account created successfully! Please log in.");
      } else if (mode === "login") {
        onLogin(data);
      } else if (mode === "forgot") {
        setSuccess(
          "If your account exists, a password reset link has been sent to your email."
        );
      } else if (mode === "reset") {
        setPassword("");
        setConfirmPassword("");
        setResetToken("");
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname
        );
        setMode("login");
        setSuccess("Password reset successful! Please log in with your new password.");
      }

    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot connect to backend. Please start FastAPI."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">

        <div className="auth-brand-icon">◇</div>

        <p className="auth-eyebrow">INTELLIGENT VISION SYSTEM</p>
        <h1>RoboVision AI</h1>

        <p className="auth-subtitle">
          Your intelligent visual assistant
        </p>

        {(mode === "login" || mode === "signup") && (
          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => changeMode("login")}
            >
              Login
            </button>

            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => changeMode("signup")}
            >
              Sign Up
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit}>

          {mode === "signup" && (
            <>
              <label>Full Name</label>
              <input
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
            </>
          )}

          {(mode === "login" || mode === "signup" || mode === "forgot") && (
            <>
              <label>Email Address</label>
              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </>
          )}

          {(mode === "login" || mode === "signup" || mode === "reset") && (
            <>
              <label>
                {mode === "reset" ? "New Password" : "Password"}
              </label>
              <input
                type="password"
                placeholder={
                  mode === "reset"
                    ? "Enter your new password"
                    : "Enter your password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={8}
                required
              />
            </>
          )}

          {(mode === "signup" || mode === "reset") && (
            <>
              <label>Confirm Password</label>
              <input
                type="password"
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </>
          )}

          {mode === "forgot" && (
            <p className="auth-subtitle">
              Enter your registered email address. We will send you a
              password reset link.
            </p>
          )}

          {mode === "reset" && (
            <p className="auth-subtitle">
              Create a new password for your RoboVision AI account.
            </p>
          )}

          {error && <p className="auth-error">{error}</p>}
          {success && <p className="auth-success">{success}</p>}

          {mode === "login" && (
            <div style={{ textAlign: "right", margin: "12px 0 18px" }}>
              <button
                type="button"
                className="auth-forgot-link"
                onClick={() => changeMode("forgot")}
              >
                Forgot Password?
              </button>
            </div>
          )}

          <button
            className="auth-submit"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Login to Dashboard →"
                : mode === "signup"
                  ? "Create Account →"
                  : mode === "forgot"
                    ? "Send Reset Link →"
                    : "Reset Password →"}
          </button>

        </form>

        {(mode === "forgot" || mode === "reset") && (
          <p className="auth-footer">
            <button
              type="button"
              className="auth-forgot-link"
              onClick={() => changeMode("login")}
            >
              ← Back to Login
            </button>
          </p>
        )}

        <p className="auth-footer">
          Powered by RoboVision AI
        </p>

      </div>
    </div>
  );
}

export default Auth;
