// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Api } from "./api";
import { QuoteForm } from "./QuoteForm";
import { fakeApi, savedQuote, testConfig } from "./testUtils";

afterEach(cleanup);

const setup = (api: Partial<Api> = {}) => {
  const user = userEvent.setup();
  render(<QuoteForm api={fakeApi(api)} config={testConfig} />);
  return user;
};

const total = () => screen.getByTestId("total").textContent;

async function fillCustomer(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Customer name"), "Jordan Example");
  await user.type(screen.getByLabelText("Email"), "jordan@example.com");
  await user.type(screen.getByLabelText("Street address"), "12 Sample Lane");
  await user.type(screen.getByLabelText("City"), "Wylie");
  await user.type(screen.getByLabelText("ZIP"), "75098");
}

async function fillFirstSection(user: ReturnType<typeof userEvent.setup>, length = "100", height = "6") {
  const section = screen.getByRole("group", { name: "Section 1" });
  await user.clear(within(section).getByLabelText("Length (ft)"));
  await user.type(within(section).getByLabelText("Length (ft)"), length);
  await user.clear(within(section).getByLabelText("Height (ft)"));
  await user.type(within(section).getByLabelText("Height (ft)"), height);
}

describe("QuoteForm", () => {
  it("shows no price until there is something to price", () => {
    setup();
    expect(total()).toBe("—");
  });

  it("prices the fence as the measurements are typed", async () => {
    const user = setup();
    await fillFirstSection(user); // 100 x 6 x 1 side at $1.00
    expect(total()).toBe("$600.00");
    expect(screen.getByText(/600 sq ft/)).toBeTruthy();
  });

  it("doubles the area when both sides are stained", async () => {
    const user = setup();
    await fillFirstSection(user);
    await user.selectOptions(within(screen.getByRole("group", { name: "Section 1" })).getByLabelText("Sides"), "2");
    expect(total()).toBe("$1,200.00");
  });

  it("adds prep for a weathered fence", async () => {
    const user = setup();
    await fillFirstSection(user);
    await user.selectOptions(within(screen.getByRole("group", { name: "Section 1" })).getByLabelText("Condition"), "weathered");
    expect(total()).toBe("$690.00");
  });

  it("adds and removes sections", async () => {
    const user = setup();
    await fillFirstSection(user);
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const second = screen.getByRole("group", { name: "Section 2" });
    await user.type(within(second).getByLabelText("Length (ft)"), "50");
    await user.clear(within(second).getByLabelText("Height (ft)"));
    await user.type(within(second).getByLabelText("Height (ft)"), "4");
    expect(total()).toBe("$800.00");
    await user.click(within(second).getByRole("button", { name: "Remove section 2" }));
    expect(total()).toBe("$600.00");
    expect(screen.queryByRole("group", { name: "Section 2" })).toBeNull();
  });

  it("charges for gates and for paying by Zelle", async () => {
    const user = setup();
    await fillFirstSection(user);
    await user.clear(screen.getByLabelText("Gates"));
    await user.type(screen.getByLabelText("Gates"), "2");
    expect(total()).toBe("$690.00");
    await user.click(screen.getByLabelText(/Zelle/));
    expect(total()).toBe("$890.00");
    expect(screen.getByText("Zelle payment surcharge")).toBeTruthy();
  });

  it("lets the quoter pick the stain colour", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "Slate Gray" }));
    expect((screen.getByRole("radio", { name: "Slate Gray" }) as HTMLInputElement).checked).toBe(true);
  });

  it("shows the crew what the job leaves after materials", async () => {
    const user = setup();
    await fillFirstSection(user); // $600 work; 600 sq ft -> 1 pail $200 + $50 = $250
    const internal = screen.getByRole("region", { name: /crew/i });
    expect(within(internal).getByText("$250.00")).toBeTruthy();
    expect(within(internal).getByText("$350.00")).toBeTruthy();
  });

  it("points out what is missing instead of saving an incomplete quote", async () => {
    const saveQuote = vi.fn();
    const user = setup({ saveQuote });
    await fillFirstSection(user);
    await user.click(screen.getByRole("button", { name: "Save quote" }));
    expect(screen.getByText("Enter the customer's name.")).toBeTruthy();
    expect(screen.getByText("Enter a phone number or an email address.")).toBeTruthy();
    expect(saveQuote).not.toHaveBeenCalled();
  });

  it("saves a complete quote and offers the PDF", async () => {
    const saveQuote = vi.fn<Api["saveQuote"]>().mockResolvedValue({ ok: true, saved: savedQuote() });
    const user = setup({ saveQuote });
    await fillCustomer(user);
    await fillFirstSection(user);
    await user.click(screen.getByLabelText(/may contact/i));
    await user.click(screen.getByRole("button", { name: "Save quote" }));

    expect(saveQuote).toHaveBeenCalledWith({
      customer: {
        name: "Jordan Example", email: "jordan@example.com", phone: "", addressLine: "12 Sample Lane",
        city: "Wylie", state: "TX", zip: "75098", contactConsent: true, notes: "",
      },
      job: {
        sections: [{ label: "Back fence", lengthFt: 100, heightFt: 6, sides: 1, condition: "good" }],
        gates: 0, paymentMethod: "cash", paintId: "pecan",
      },
    });
    expect(await screen.findByText(/Q-0007/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /PDF/ }).getAttribute("href")).toBe("/api/quotes/7/pdf");
  });

  it("starts a fresh form after a save", async () => {
    const user = setup({ saveQuote: () => Promise.resolve({ ok: true, saved: savedQuote() }) });
    await fillCustomer(user);
    await fillFirstSection(user);
    await user.click(screen.getByRole("button", { name: "Save quote" }));
    await user.click(await screen.findByRole("button", { name: "New quote" }));
    expect((screen.getByLabelText("Customer name") as HTMLInputElement).value).toBe("");
    expect(total()).toBe("—");
  });

  it("shows problems the server reports", async () => {
    const user = setup({
      saveQuote: () => Promise.resolve({ ok: false, errors: { "customer.zip": "Enter a 5-digit ZIP code." } }),
    });
    await fillCustomer(user);
    await fillFirstSection(user);
    await user.click(screen.getByRole("button", { name: "Save quote" }));
    expect(await screen.findByText("Enter a 5-digit ZIP code.")).toBeTruthy();
  });

  it("says so when the save fails, and keeps what was typed", async () => {
    const user = setup({ saveQuote: () => Promise.reject(new Error("network down")) });
    await fillCustomer(user);
    await fillFirstSection(user);
    await user.click(screen.getByRole("button", { name: "Save quote" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByLabelText("Customer name") as HTMLInputElement).value).toBe("Jordan Example");
  });

  it("starts from an existing customer's details when given one", () => {
    render(
      <QuoteForm api={fakeApi()} config={testConfig} initialCustomer={savedQuote().customer} />,
    );
    expect((screen.getByLabelText("Customer name") as HTMLInputElement).value).toBe("Jordan Example");
    expect((screen.getByLabelText("ZIP") as HTMLInputElement).value).toBe("75098");
  });
});
