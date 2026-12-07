import { useMemo, useState, type FormEvent } from "react";
import {
  calculateQuote,
  estimateJobCosts,
  validateQuoteRequest,
  type CustomerInput,
  type FenceCondition,
  type PaymentMethod,
  type Quote,
} from "@picketline/core";
import { pdfUrl, type Api, type AppConfig, type SavedQuote } from "./api";
import { money } from "./format";

interface SectionDraft {
  key: number;
  label: string;
  lengthFt: string;
  heightFt: string;
  sides: "1" | "2";
  condition: FenceCondition;
}

const DEFAULT_LABELS = ["Back fence", "Left side", "Right side", "Front"];
const CONDITION_HINT: Record<FenceCondition, string> = {
  good: "Good — clean, sound wood",
  weathered: "Weathered — grey, needs extra prep",
  poor: "Poor — heavy mildew or peeling",
};

const emptyCustomer: CustomerInput = {
  name: "", email: "", phone: "", addressLine: "", city: "", state: "TX", zip: "", contactConsent: false, notes: "",
};

const newSection = (index: number, key: number): SectionDraft => ({
  key,
  label: DEFAULT_LABELS[index] ?? `Section ${index + 1}`,
  lengthFt: "",
  heightFt: "6",
  sides: "1",
  condition: "good",
});

const toNumber = (text: string): number => (text.trim() === "" ? Number.NaN : Number(text));

interface Props {
  api: Api;
  config: AppConfig;
  initialCustomer?: CustomerInput;
}

export function QuoteForm({ api, config, initialCustomer }: Props) {
  const { prices } = config;
  const [customer, setCustomer] = useState<CustomerInput>(() =>
    initialCustomer
      ? {
          name: initialCustomer.name, email: initialCustomer.email, phone: initialCustomer.phone,
          addressLine: initialCustomer.addressLine, city: initialCustomer.city, state: initialCustomer.state,
          zip: initialCustomer.zip, contactConsent: initialCustomer.contactConsent, notes: initialCustomer.notes,
        }
      : emptyCustomer,
  );
  const [sections, setSections] = useState<SectionDraft[]>(() => [newSection(0, 0)]);
  const [nextKey, setNextKey] = useState(1);
  const [gates, setGates] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paintId, setPaintId] = useState(prices.paints[0]?.id ?? "");
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState<SavedQuote | null>(null);

  const request = useMemo(
    () => ({
      customer,
      job: {
        sections: sections.map((s) => ({
          label: s.label,
          lengthFt: toNumber(s.lengthFt),
          heightFt: toNumber(s.heightFt),
          sides: Number(s.sides) as 1 | 2,
          condition: s.condition,
        })),
        gates: toNumber(gates),
        paymentMethod,
        paintId,
      },
    }),
    [customer, sections, gates, paymentMethod, paintId],
  );

  const checked = useMemo(() => validateQuoteRequest(request, prices), [request, prices]);
  const localErrors = checked.ok ? {} : checked.errors;
  const jobIsPriceable = !Object.keys(localErrors).some((field) => field.startsWith("job."));

  // The same pure pricing code the server runs, so the total updates as you type.
  const quote: Quote | null = useMemo(
    () => (jobIsPriceable ? calculateQuote(request.job, prices) : null),
    [jobIsPriceable, request.job, prices],
  );
  const costs = quote
    ? estimateJobCosts(
        {
          workCents: Math.max(quote.subtotalCents, prices.minimumChargeCents),
          areaSqFt: quote.totalAreaSqFt,
          crewSize: config.crewSize,
        },
        config.materials,
      )
    : null;

  const errors: Record<string, string> = { ...(showErrors ? localErrors : {}), ...serverErrors };
  const problemCount = Object.keys(errors).length;

  const setField = <K extends keyof CustomerInput>(field: K, value: CustomerInput[K]) => {
    setCustomer((c) => ({ ...c, [field]: value }));
    setServerErrors({});
  };
  const setSection = (key: number, patch: Partial<SectionDraft>) => {
    setSections((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
    setServerErrors({});
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSaveFailed(false);
    if (!checked.ok) return;
    setSaving(true);
    try {
      const result = await api.saveQuote(checked.value);
      if (result.ok) setSaved(result.saved);
      else setServerErrors(result.errors);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setCustomer(emptyCustomer);
    setSections([newSection(0, nextKey)]);
    setNextKey((k) => k + 1);
    setGates("0");
    setPaymentMethod("cash");
    setPaintId(prices.paints[0]?.id ?? "");
    setShowErrors(false);
    setServerErrors({});
    setSaved(null);
  };

  if (saved) {
    return (
      <section className="card saved">
        <p className="eyebrow">Quote saved</p>
        <h2>{saved.quoteNumber} for {saved.customer.name}</h2>
        <p className="saved-total">{money(saved.quote.totalCents)}</p>
        <p className="muted">The customer is in your customer list. Open the PDF to print it or send it.</p>
        <div className="actions">
          <a className="primary button" href={pdfUrl(saved.id)} target="_blank" rel="noreferrer">Open PDF</a>
          <button className="secondary" onClick={reset}>New quote</button>
        </div>
      </section>
    );
  }

  const text = (field: keyof CustomerInput & string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} error={errors[`customer.${field}`]} className={props.className}>
      <input {...props} className={undefined} value={customer[field] as string} onChange={(e) => setField(field, e.target.value as never)} />
    </Field>
  );

  return (
    <form className="quote-layout" onSubmit={submit} noValidate>
      <div className="quote-main">
        <section className="card">
          <h2>Customer</h2>
          <div className="grid">
            {text("name", "Customer name", { autoComplete: "off", className: "span-2" })}
            {text("phone", "Phone", { type: "tel", inputMode: "tel", autoComplete: "off" })}
            {text("email", "Email", { type: "email", autoComplete: "off" })}
            {text("addressLine", "Street address", { autoComplete: "off", className: "span-2" })}
            {text("city", "City", { autoComplete: "off" })}
            <div className="grid-2">
              {text("state", "State", { maxLength: 2, autoComplete: "off" })}
              {text("zip", "ZIP", { inputMode: "numeric", autoComplete: "off" })}
            </div>
            <Field label="Notes" error={errors["customer.notes"]} className="span-2">
              <textarea rows={2} value={customer.notes} onChange={(e) => setField("notes", e.target.value)} placeholder="Gate code, dog in yard, best time to call…" />
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={customer.contactConsent} onChange={(e) => setField("contactConsent", e.target.checked)} />
            <span>Customer agreed we may contact them later (thank-you notes, reminders)</span>
          </label>
        </section>

        <section className="card">
          <h2>Fence</h2>
          <p className="muted">Measure each run on site. One section per run of fence with the same height and condition.</p>
          {errors["job.sections"] && <p className="field-error">{errors["job.sections"]}</p>}
          {sections.map((s, i) => {
            const at = `job.sections.${i}`;
            return (
              <fieldset key={s.key} className="section" aria-label={`Section ${i + 1}`}>
                <div className="section-head">
                  <Field label="Name" error={errors[`${at}.label`]}>
                    <input value={s.label} onChange={(e) => setSection(s.key, { label: e.target.value })} />
                  </Field>
                  {sections.length > 1 && (
                    <button type="button" className="link danger" aria-label={`Remove section ${i + 1}`} onClick={() => setSections((all) => all.filter((x) => x.key !== s.key))}>
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid-4">
                  <Field label="Length (ft)" error={errors[`${at}.lengthFt`]}>
                    <input inputMode="decimal" value={s.lengthFt} onChange={(e) => setSection(s.key, { lengthFt: e.target.value })} placeholder="e.g. 120" />
                  </Field>
                  <Field label="Height (ft)" error={errors[`${at}.heightFt`]}>
                    <input inputMode="decimal" value={s.heightFt} onChange={(e) => setSection(s.key, { heightFt: e.target.value })} />
                  </Field>
                  <Field label="Sides" error={errors[`${at}.sides`]}>
                    <select value={s.sides} onChange={(e) => setSection(s.key, { sides: e.target.value as "1" | "2" })}>
                      <option value="1">One side</option>
                      <option value="2">Both sides</option>
                    </select>
                  </Field>
                  <Field label="Condition" error={errors[`${at}.condition`]}>
                    <select value={s.condition} onChange={(e) => setSection(s.key, { condition: e.target.value as FenceCondition })}>
                      {(Object.keys(prices.conditionSurchargePct) as FenceCondition[]).map((c) => (
                        <option key={c} value={c}>{CONDITION_HINT[c] ?? c}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </fieldset>
            );
          })}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSections((all) => [...all, newSection(all.length, nextKey)]);
              setNextKey((k) => k + 1);
            }}
          >
            Add section
          </button>
        </section>

        <section className="card">
          <h2>Job details</h2>
          <div className="grid">
            <Field label="Gates" error={errors["job.gates"]}>
              <input inputMode="numeric" value={gates} onChange={(e) => { setGates(e.target.value); setServerErrors({}); }} />
            </Field>
            <fieldset className="choice">
              <legend>Payment</legend>
              {(Object.keys(prices.paymentSurchargeCents) as PaymentMethod[]).map((method) => {
                const extra = prices.paymentSurchargeCents[method];
                const name = method === "cash" ? "Cash" : "Zelle";
                return (
                  <label key={method} className="radio">
                    <input type="radio" name="payment" checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} />
                    <span>{extra > 0 ? `${name} (+${money(extra)})` : name}</span>
                  </label>
                );
              })}
            </fieldset>
          </div>
          <fieldset className="choice">
            <legend>Stain colour</legend>
            <div className="swatches">
              {prices.paints.map((p) => (
                <label key={p.id} className={paintId === p.id ? "swatch selected" : "swatch"}>
                  <input type="radio" name="paint" checked={paintId === p.id} onChange={() => setPaintId(p.id)} />
                  <span className="chip" style={{ background: p.hex }} aria-hidden="true" />
                  <span>{p.name}</span>
                </label>
              ))}
            </div>
            {errors["job.paintId"] && <p className="field-error">{errors["job.paintId"]}</p>}
          </fieldset>
        </section>
      </div>

      <aside className="quote-side">
        <section className="card summary">
          <h2>Estimate</h2>
          {quote ? (
            <>
              <p className="muted"><strong>{quote.totalAreaSqFt.toLocaleString("en-US")}</strong> sq ft to stain · {quote.paint.name}</p>
              <ul className="lines">
                {quote.lineItems.map((line, i) => (
                  <li key={i}><span>{line.description}</span><span>{money(line.amountCents)}</span></li>
                ))}
                {quote.includedServices.map((service) => (
                  <li key={service} className="included"><span>{service}</span><span>No charge</span></li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">Enter the fence measurements to see the price.</p>
          )}
          <div className="total-row">
            <span>Total</span>
            <span data-testid="total">{quote ? money(quote.totalCents) : "—"}</span>
          </div>
          {showErrors && problemCount > 0 && (
            <p className="field-error">Fix the {problemCount === 1 ? "highlighted field" : `${problemCount} highlighted fields`} to save.</p>
          )}
          {saveFailed && <p role="alert" className="error-banner">Could not save the quote. Nothing was lost — check your connection and try again.</p>}
          <button className="primary wide" type="submit" disabled={saving}>Save quote</button>
        </section>

        {costs && quote && (
          <section className="card internal" aria-label="For the crew (not shown to the customer)">
            <p className="eyebrow">For the crew · not on the customer's PDF</p>
            <ul className="lines">
              <li><span>Materials (stain and supplies, estimated)</span><span>{money(costs.materialsCents)}</span></li>
              <li><span>Left for labour</span><span>{money(costs.labourCents)}</span></li>
              <li className="muted"><span>Per person ({config.crewSize})</span><span>{money(costs.labourPerPersonCents)}</span></li>
            </ul>
            {costs.labourCents < 0 && <p className="field-error">This job would not cover its materials.</p>}
          </section>
        )}
      </aside>
    </form>
  );
}

function Field({ label, error, className, children }: { label: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={["field", className, error ? "invalid" : ""].filter(Boolean).join(" ")}>
      <span>{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}
