import { clayCompanySchema, type ClayPage, type ClayContact } from "./clay";

export async function clayRequest(path: string, body?: object): Promise<Record<string, unknown>> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["CLAY_API_KEY"];
  if (!apiKey || !connectionKey) throw new Error("Clay is not connected. Check project connectors.");
  const response = await fetch(`https://connector-gateway.lovable.dev/clay${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "X-Connection-Api-Key": connectionKey, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error(`Clay request failed [${response.status}]: ${text}`);
    let message = text;
    try { const parsed = JSON.parse(text) as { message?: string }; message = parsed.message ?? text; } catch { /* Keep provider failure text. */ }
    throw new Error(`Clay (${response.status}): ${message}`);
  }
  return await response.json() as Record<string, unknown>;
}

async function checkReference() {
  const result = await clayRequest("/search/query-mode/reference");
  if (typeof result["reference"] !== "string") throw new Error("Clay did not return its search field reference.");
}
const values = (items: string[]) => items.map((value) => JSON.stringify(value)).join(", ");

export async function searchClay(countries: string[], keywords: string[], existingId?: string): Promise<ClayPage> {
  let searchId = existingId;
  if (!searchId) {
    await checkReference();
    const query = `select from companies where locations.any(is_headquarters = true and country_name in (${values(countries)}))${keywords.length ? ` and description contains (${values(keywords)})` : ""}`;
    const created = await clayRequest("/search/query-mode", { query });
    if (typeof created["search_id"] !== "string") throw new Error("Clay did not return a search reference.");
    searchId = created["search_id"];
  }
  const page = await clayRequest(`/search/query-mode/${searchId}/run`, { limit: 10 });
  if (!Array.isArray(page["data"])) throw new Error("Clay returned an invalid company page.");
  const companies = page["data"].map((row: unknown) => clayCompanySchema.parse(row));
  return { companies, searchId, hasMore: page["has_more"] === true };
}

export async function findClayContacts(domain: string): Promise<ClayContact[]> {
  await checkReference();
  const query = `select from people where clay.filter_to_companies((${values([domain])})) and experiences.any(is_current = true and job_title is_similar_to ("HR", "recruitment"))`;
  const created = await clayRequest("/search/query-mode", { query });
  if (typeof created["search_id"] !== "string") throw new Error("Clay did not return a contact search reference.");
  const page = await clayRequest(`/search/query-mode/${created["search_id"]}/run`, { limit: 5 });
  if (!Array.isArray(page["data"])) throw new Error("Clay returned invalid contacts.");
  return page["data"].map((raw: unknown) => {
    const row = raw as Record<string, unknown>;
    const text = (key: string) => typeof row[key] === "string" ? row[key] as string : "";
    const experiences = Array.isArray(row["matched_experiences"]) ? row["matched_experiences"] as Record<string, unknown>[] : [];
    const role = experiences.map((experience) => experience["title"]).filter((title): title is string => typeof title === "string").join(" / ");
    return { name: text("name"), role: role || text("latest_experience_title"), linkedin: text("linkedin_url") || text("url"), email: text("email") || null };
  }).filter((contact) => contact.name);
}
