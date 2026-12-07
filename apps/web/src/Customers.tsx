import { useEffect, useState } from "react";
import { pdfUrl, type Api, type Customer, type CustomerSummary, type QuoteSummary } from "./api";
import { money, shortDate } from "./format";

interface Props {
  api: Api;
  onNewQuote: (customer: Customer) => void;
}

export function Customers({ api, onNewQuote }: Props) {
  const [list, setList] = useState<CustomerSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<{ customer: Customer; quotes: QuoteSummary[] } | null>(null);

  useEffect(() => {
    let live = true;
    api.customers().then((c) => live && setList(c), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [api]);

  if (failed) return <p role="alert" className="error-banner">Could not load customers. Reload the page to try again.</p>;
  if (!list) return <p className="muted">Loading customers…</p>;

  if (open) {
    const c = open.customer;
    return (
      <section className="card">
        <button className="link" onClick={() => setOpen(null)}>← All customers</button>
        <div className="detail-head">
          <div>
            <h2>{c.name}</h2>
            <p>{c.addressLine}, {c.city}, {c.state} {c.zip}</p>
            <p className="muted">{[c.phone, c.email].filter(Boolean).join(" · ")}</p>
            {c.notes && <p className="muted">Notes: {c.notes}</p>}
            <ConsentBadge ok={c.contactConsent} />
          </div>
          <button className="primary" onClick={() => onNewQuote(c)}>New quote for {c.name}</button>
        </div>
        <table className="table">
          <thead><tr><th>Quote</th><th>Date</th><th className="num">Total</th><th /></tr></thead>
          <tbody>
            {open.quotes.map((q) => (
              <tr key={q.id}>
                <td>{q.quoteNumber}</td>
                <td>{shortDate(q.issuedOn)}</td>
                <td className="num">{money(q.totalCents)}</td>
                <td className="num"><a href={pdfUrl(q.id)} target="_blank" rel="noreferrer">Open PDF</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  const needle = search.trim().toLowerCase();
  const shown = needle
    ? list.filter((c) => [c.name, c.email, c.phone, c.city, c.addressLine].some((v) => v.toLowerCase().includes(needle)))
    : list;

  return (
    <section className="card">
      <div className="detail-head">
        <h2>Customers</h2>
        <input className="search" type="search" aria-label="Search customers" placeholder="Search name, email, city…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.length === 0 ? (
        <p className="muted">No customers yet. Saved quotes add their customers here.</p>
      ) : shown.length === 0 ? (
        <p className="muted">Nobody matches “{search}”.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Name</th><th>Contact</th><th>City</th><th>Quotes</th><th>Last quote</th><th>Follow-up</th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>
                    <button className="link strong" onClick={() => api.customer(c.id).then(setOpen, () => setFailed(true))}>{c.name}</button>
                  </td>
                  <td className="muted">{c.phone || c.email}</td>
                  <td>{c.city}</td>
                  <td>{c.quoteCount === 1 ? "1 quote" : `${c.quoteCount} quotes`}</td>
                  <td>{c.lastQuoteAt ? shortDate(c.lastQuoteAt) : "—"}</td>
                  <td><ConsentBadge ok={c.contactConsent} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ConsentBadge({ ok }: { ok: boolean }) {
  return <span className={ok ? "badge ok" : "badge"}>{ok ? "OK to contact" : "Do not contact"}</span>;
}
