import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { claySearchSchema, clayCompanySchema } from "./clay";

export const searchClayCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => claySearchSchema.parse(data))
  .handler(async ({ data }) => {
    const { searchClay } = await import("./clay.server");
    return searchClay(data.countries, data.keywords, data.searchId);
  });

export const saveClayCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ company: clayCompanySchema, kind: z.enum(["employer", "education"]) }).parse(data))
  .handler(async ({ data, context }) => {
    const company = data.company;
    if (!company.country || !company.domain) throw new Error("This result needs a country and website before saving.");
    const domain = new URL(company.domain.startsWith("http") ? company.domain : `https://${company.domain}`).hostname.toLowerCase().replace(/^www\./, "");
    const website = `https://${domain}`;
    const { data: matches, error: lookupError } = await context.supabase.from("leads").select("id").eq("kind", data.kind).eq("website", website).limit(1);
    if (lookupError) throw lookupError;
    const match = matches?.[0];
    if (match) return { id: match.id, existing: true };
    const { data: lead, error } = await context.supabase.from("leads").insert({
      company: company.name, country: company.country, website, kind: data.kind,
      sector: company.industry, address: company.location, workforce_size: company.size,
      profile_summary: company.description, linkedin: company.linkedin_url || null,
      source: "clay", source_url: company.linkedin_url || website, created_by: context.userId,
      notes: "Clay source-reported company. Hiring and contacts are not independently verified.",
    }).select("id").single();
    if (error) throw error;
    return { id: lead.id, existing: false };
  });

export const enrichClayLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ leadId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: lead, error } = await context.supabase.from("leads").select("website").eq("id", data.leadId).single();
    if (error) throw error;
    if (!lead.website) throw new Error("Save a company website before looking up contacts.");
    const { findClayContacts } = await import("./clay.server");
    return findClayContacts(new URL(lead.website).hostname);
  });

export const saveClayContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ leadId: z.string().uuid(), name: z.string().min(1).max(300), role: z.string().max(300), linkedin: z.string().max(1000), email: z.string().email().nullable() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("leads").update({
      contact_name: data.name, contact_role: data.role,
      ...(data.linkedin ? { linkedin: data.linkedin } : {}),
      ...(data.email ? { email: data.email, email_source: "clay" } : {}),
    }).eq("id", data.leadId);
    if (error) throw error;
    return { saved: true };
  });
