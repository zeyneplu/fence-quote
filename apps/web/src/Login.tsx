import { useState, type FormEvent } from "react";
import type { Api, BrandingInfo } from "./api";

export function Login({ api, branding, onLoggedIn }: { api: Api; branding: BrandingInfo; onLoggedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await api.login(password);
      if (result.ok) onLoggedIn();
      else setMessage(result.message);
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        {branding.hasLogo ? (
          <img className="login-logo" src="/api/branding/logo" alt={branding.businessName} />
        ) : (
          <h1>{branding.businessName}</h1>
        )}
        <p className="muted">Quote tool — staff only</p>
        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {message && <p role="alert" className="error-banner">{message}</p>}
        <button className="primary" type="submit" disabled={busy}>Log in</button>
      </form>
    </main>
  );
}
