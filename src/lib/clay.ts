import { z } from "zod";

export const clayCompanySchema = z.object({
  name: z.string().min(1).max(300), domain: z.string().max(500).default(""),
  country: z.string().max(100).default(""), description: z.string().max(15000).default(""),
  industry: z.string().max(300).default(""), linkedin_url: z.string().max(1000).default(""),
  location: z.string().max(500).default(""), size: z.string().max(100).default(""),
});
export type ClayCompany = z.infer<typeof clayCompanySchema>;
export const claySearchSchema = z.object({
  countries: z.array(z.string().min(1).max(100)).min(1).max(20),
  keywords: z.array(z.string().min(1).max(100)).max(10),
  searchId: z.string().regex(/^search_[a-zA-Z0-9]+$/).optional(),
});
export type ClayPage = { companies: ClayCompany[]; searchId: string; hasMore: boolean };
export type ClayContact = { name: string; role: string; linkedin: string; email: string | null };
