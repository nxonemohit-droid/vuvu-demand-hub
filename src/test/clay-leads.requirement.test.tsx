import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClayLeadFinder } from "@/components/ClayLeadFinder";

const rpc = vi.hoisted(() => ({ search: vi.fn(), save: vi.fn(), enrich: vi.fn(), contact: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
// RPCs are the network boundary; keep the real page interactions and query lifecycle.
vi.mock("@/lib/clay.functions", () => ({ searchClayCompanies: rpc.search, saveClayCompany: rpc.save, enrichClayLead: rpc.enrich, saveClayContact: rpc.contact }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const company = { name: "Baltic Workshop", domain: "workshop.example", country: "Latvia", description: "Construction services", industry: "Construction", linkedin_url: "", location: "Riga", size: "50" };
const leadId = "11111111-1111-4111-8111-111111111111";
function open() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><ClayLeadFinder countries={["Latvia"]} keywords={["construction"]} kind="employer" /></QueryClientProvider>); }
beforeEach(() => {
  vi.clearAllMocks();
  rpc.search.mockResolvedValue({ companies: [company], searchId: "search_test", hasMore: true });
  rpc.save.mockResolvedValue({ id: leadId, existing: false });
  rpc.enrich.mockResolvedValue([{ name: "Alex Taylor", role: "HR Manager", linkedin: "https://www.linkedin.com/in/example", email: null }]);
  rpc.contact.mockResolvedValue({ saved: true });
});
afterEach(cleanup);
describe("Find and enrich leads with Clay", () => {
  it("The owner finds companies with the chosen countries and keywords and saves a lead", async () => {
    open(); fireEvent.click(screen.getByRole("button", { name: "Find leads with Clay" }));
    expect(await screen.findByText("Baltic Workshop")).toBeInTheDocument();
    expect(rpc.search).toHaveBeenCalledWith({ data: { countries: ["Latvia"], keywords: ["construction"] } });
    fireEvent.click(screen.getByRole("button", { name: "Save lead" }));
    expect(await screen.findByRole("button", { name: "Saved to leads" })).toBeDisabled();
    expect(rpc.save.mock.calls[0]?.[0]).toEqual({ data: { company, kind: "employer" } });
  });
  it("The owner loads the next company page without restarting the Clay search", async () => {
    open(); fireEvent.click(screen.getByRole("button", { name: "Find leads with Clay" }));
    await screen.findByText("Baltic Workshop");
    rpc.search.mockResolvedValueOnce({ companies: [{ ...company, name: "Riga Factory", domain: "factory.example" }], searchId: "search_test", hasMore: false });
    fireEvent.click(screen.getByRole("button", { name: "Load more Clay leads" }));
    expect(await screen.findByText("Riga Factory")).toBeInTheDocument();
    expect(screen.getByText("Baltic Workshop")).toBeInTheDocument();
    expect(rpc.search.mock.calls[1]?.[0]).toEqual({ data: { countries: ["Latvia"], keywords: ["construction"], searchId: "search_test" } });
  });
  it("The owner previews a Clay contact before choosing it for a saved lead", async () => {
    open(); fireEvent.click(screen.getByRole("button", { name: "Find leads with Clay" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save lead" }));
    fireEvent.click(await screen.findByRole("button", { name: "Find contacts" }));
    expect(await screen.findByText("Alex Taylor · HR Manager")).toBeInTheDocument();
    expect(screen.getByText("Email not provided by Clay")).toBeInTheDocument();
    expect(rpc.contact).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use this contact" }));
    await waitFor(() => expect(rpc.contact).toHaveBeenCalled());
    expect(rpc.contact.mock.calls[0]?.[0]).toEqual({ data: { leadId, name: "Alex Taylor", role: "HR Manager", linkedin: "https://www.linkedin.com/in/example", email: null } });
  });
});
