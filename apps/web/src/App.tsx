import { useCallback, useEffect, useState } from "react";
import type { Api, AppConfig, BrandingInfo, Customer } from "./api";
import { Customers } from "./Customers";
import { UNAUTHORIZED_EVENT } from "./httpApi";
import { Login } from "./Login";
import { QuoteForm } from "./QuoteForm";

type Screen = "quote" | "customers";

export function App({ api }: { api: Api }) {
  const [branding, setBranding] = useState<BrandingInfo | null>(null);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [screen, setScreen] = useState<Screen>("quote");
  const [prefill, setPrefill] = useState<Customer | undefined>();
  const [formKey, setFormKey] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.branding().then(setBranding, () => setBranding({ businessName: "Fence quotes", hasLogo: false }));
    api.hasSession().then(setLoggedIn, () => setFailed(true));
  }, [api]);

  useEffect(() => {
    if (loggedIn) api.config().then(setConfig, () => setFailed(true));
    else setConfig(null);
  }, [api, loggedIn]);

  useEffect(() => {
    const expired = () => setLoggedIn(false);
    window.addEventListener(UNAUTHORIZED_EVENT, expired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, expired);
  }, []);

  const newQuote = useCallback((customer?: Customer) => {
    setPrefill(customer);
    setFormKey((k) => k + 1);
    setScreen("quote");
  }, []);

  if (failed) return <main className="login"><p role="alert" className="error-banner">Could not reach the server. Reload the page to try again.</p></main>;
  if (!branding || loggedIn === null) return <main className="login"><p className="muted">Loading…</p></main>;
  if (!loggedIn) return <Login api={api} branding={branding} onLoggedIn={() => setLoggedIn(true)} />;
  if (!config) return <main className="login"><p className="muted">Loading…</p></main>;

  return (
    <>
      <header className="topbar">
        <div className="brand">
          {branding.hasLogo && <img src="/api/branding/logo" alt="" />}
          <span>{config.businessName}</span>
        </div>
        <nav>
          <button className={screen === "quote" ? "tab active" : "tab"} onClick={() => newQuote()}>New quote</button>
          <button className={screen === "customers" ? "tab active" : "tab"} onClick={() => setScreen("customers")}>Customers</button>
          <button className="tab" onClick={() => void api.logout().finally(() => setLoggedIn(false))}>Log out</button>
        </nav>
      </header>
      <main className="page">
        {screen === "quote" ? (
          <QuoteForm key={formKey} api={api} config={config} initialCustomer={prefill} />
        ) : (
          <Customers api={api} onNewQuote={newQuote} />
        )}
      </main>
    </>
  );
}
