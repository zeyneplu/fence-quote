// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Api, CustomerSummary } from "./api";
import { App } from "./App";
import { Customers } from "./Customers";
import { Login } from "./Login";
import { fakeApi, savedQuote } from "./testUtils";

afterEach(cleanup);

const customer = (over: Partial<CustomerSummary>): CustomerSummary => ({
  ...savedQuote().customer,
  quoteCount: 1,
  lastQuoteAt: "2026-12-07T15:00:00.000Z",
  ...over,
});

describe("Login", () => {
  it("shows the server's message for a wrong password", async () => {
    const user = userEvent.setup();
    const onLoggedIn = vi.fn();
    render(
      <Login
        api={fakeApi({ login: () => Promise.resolve({ ok: false, message: "Wrong password." }) })}
        branding={{ businessName: "Test Fence Co", hasLogo: false }}
        onLoggedIn={onLoggedIn}
      />,
    );
    await user.type(screen.getByLabelText("Password"), "nope");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Wrong password.");
    expect(onLoggedIn).not.toHaveBeenCalled();
  });

  it("continues into the app with the right password", async () => {
    const user = userEvent.setup();
    const onLoggedIn = vi.fn();
    const login = vi.fn<Api["login"]>().mockResolvedValue({ ok: true });
    render(<Login api={fakeApi({ login })} branding={{ businessName: "Test Fence Co", hasLogo: false }} onLoggedIn={onLoggedIn} />);
    await user.type(screen.getByLabelText("Password"), "secret words");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(login).toHaveBeenCalledWith("secret words");
    await vi.waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
  });
});

describe("Customers", () => {
  const list = [
    customer({ id: 1, name: "Jordan Example", quoteCount: 2 }),
    customer({ id: 2, name: "Sam Sample", email: "sam@example.com", city: "Plano", contactConsent: false }),
  ];

  it("lists customers with how many quotes each has and whether they may be contacted", async () => {
    render(<Customers api={fakeApi({ customers: () => Promise.resolve(list) })} onNewQuote={() => {}} />);
    const jordan = (await screen.findByText("Jordan Example")).closest("tr")!;
    expect(within(jordan).getByText("2 quotes")).toBeTruthy();
    expect(within(jordan).getByText("OK to contact")).toBeTruthy();
    const sam = screen.getByText("Sam Sample").closest("tr")!;
    expect(within(sam).getByText("1 quote")).toBeTruthy();
    expect(within(sam).getByText("Do not contact")).toBeTruthy();
  });

  it("filters the list by name, email or city", async () => {
    const user = userEvent.setup();
    render(<Customers api={fakeApi({ customers: () => Promise.resolve(list) })} onNewQuote={() => {}} />);
    await screen.findByText("Jordan Example");
    await user.type(screen.getByLabelText("Search customers"), "plano");
    expect(screen.queryByText("Jordan Example")).toBeNull();
    expect(screen.getByText("Sam Sample")).toBeTruthy();
  });

  it("says so when there are no customers yet", async () => {
    render(<Customers api={fakeApi()} onNewQuote={() => {}} />);
    expect(await screen.findByText(/No customers yet/)).toBeTruthy();
  });

  it("opens a customer to show their quotes with PDF links", async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      customers: () => Promise.resolve(list),
      customer: () =>
        Promise.resolve({
          customer: list[0]!,
          quotes: [{ id: 7, quoteNumber: "Q-0007", issuedOn: "2026-12-07", totalCents: 60000, createdAt: "2026-12-07T15:00:00.000Z" }],
        }),
    });
    render(<Customers api={api} onNewQuote={() => {}} />);
    await user.click(await screen.findByRole("button", { name: "Jordan Example" }));
    expect(await screen.findByText("Q-0007")).toBeTruthy();
    expect(screen.getByText("$600.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: /PDF/ }).getAttribute("href")).toBe("/api/quotes/7/pdf");
  });

  it("starts a new quote for the opened customer", async () => {
    const user = userEvent.setup();
    const onNewQuote = vi.fn();
    const api = fakeApi({
      customers: () => Promise.resolve(list),
      customer: () => Promise.resolve({ customer: list[0]!, quotes: [] }),
    });
    render(<Customers api={api} onNewQuote={onNewQuote} />);
    await user.click(await screen.findByRole("button", { name: "Jordan Example" }));
    await user.click(await screen.findByRole("button", { name: /New quote for/ }));
    expect(onNewQuote).toHaveBeenCalledWith(list[0]);
  });
});

describe("App", () => {
  it("asks for the password when there is no session", async () => {
    render(<App api={fakeApi({ hasSession: () => Promise.resolve(false) })} />);
    expect(await screen.findByLabelText("Password")).toBeTruthy();
    expect(screen.queryByLabelText("Customer name")).toBeNull();
  });

  it("opens on the quote form when logged in", async () => {
    render(<App api={fakeApi()} />);
    expect(await screen.findByLabelText("Customer name")).toBeTruthy();
    expect(screen.getByText("Test Fence Co")).toBeTruthy();
  });

  it("switches to the customers list and back", async () => {
    const user = userEvent.setup();
    render(<App api={fakeApi()} />);
    await screen.findByLabelText("Customer name");
    await user.click(screen.getByRole("button", { name: "Customers" }));
    expect(await screen.findByText(/No customers yet/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "New quote" }));
    expect(await screen.findByLabelText("Customer name")).toBeTruthy();
  });

  it("returns to the login screen after logging out", async () => {
    const user = userEvent.setup();
    const logout = vi.fn<Api["logout"]>().mockResolvedValue();
    render(<App api={fakeApi({ logout })} />);
    await screen.findByLabelText("Customer name");
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByLabelText("Password")).toBeTruthy();
    expect(logout).toHaveBeenCalled();
  });
});
