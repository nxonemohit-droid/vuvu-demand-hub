import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { searchClayCompanies, saveClayCompany, enrichClayLead, saveClayContact } from "@/lib/clay.functions";
import type { ClayCompany, ClayContact, ClayPage } from "@/lib/clay";

type Props = { countries: string[]; keywords: string[]; kind: "employer" | "education" };
export function ClayLeadFinder({ countries, keywords, kind }: Props) {
  const qc = useQueryClient();
  const searchFn = useServerFn(searchClayCompanies);
  const saveFn = useServerFn(saveClayCompany);
  const enrichFn = useServerFn(enrichClayLead);
  const contactFn = useServerFn(saveClayContact);
  const [page, setPage] = useState<ClayPage | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState<Record<string, ClayContact[]>>({});
  const [query, setQuery] = useState<Props | null>(null);
  const refresh = () => { for (const key of ["recent-leads", "lead-counts", "outreach-leads"]) void qc.invalidateQueries({ queryKey: [key] }); };
  const onError = (error: Error) => toast.error(error.message);
  const search = useMutation({ mutationFn: (vars: { data: { countries: string[]; keywords: string[]; searchId?: string } }) => searchFn(vars), onSuccess: (result, vars) => {
    setPage((previous) => vars.data.searchId && previous ? { ...result, companies: [...previous.companies, ...result.companies] } : result);
  }, onError });
  const save = useMutation({ mutationFn: (vars: { data: { company: ClayCompany; kind: "employer" | "education" } }) => saveFn(vars), onSuccess: (result, vars) => {
    setSaved((previous) => ({ ...previous, [vars.data.company.domain]: result.id })); refresh();
    toast.success(result.existing ? "Existing lead found. You can enrich its contacts." : "Clay lead saved.");
  }, onError });
  const enrich = useMutation({ mutationFn: (vars: { data: { leadId: string } }) => enrichFn(vars), onSuccess: (result, vars) => {
    setContacts((previous) => ({ ...previous, [vars.data.leadId]: result }));
  }, onError });
  const contact = useMutation({ mutationFn: (vars: { data: ClayContact & { leadId: string } }) => contactFn(vars), onSuccess: () => { refresh(); toast.success("Contact saved to Outreach."); }, onError });
  const start = () => {
    setQuery({ countries: [...countries], keywords: [...keywords], kind });
    setPage(null); setContacts({});
    search.mutate({ data: { countries, keywords } });
  };
  return <Card>
    <CardHeader><CardTitle>Clay lead finding &amp; enrichment</CardTitle>
      <CardDescription>Search with the countries and keywords selected above. Save companies, then find HR and recruitment contacts.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">10 companies per page; up to 5 contacts per lookup. Clay usage applies. No email or WhatsApp is sent by these actions.</p>
      <p className="text-sm text-muted-foreground">Clay data is source-reported, not proof of active hiring or verified contact details. Email addresses appear only when Clay provides them.</p>
      <Button onClick={start} disabled={search.isPending || !countries.length}>{search.isPending ? "Searching Clay..." : "Find leads with Clay"}</Button>
      {page && <p role="status">{page.companies.length} Clay companies found</p>}
      {page && !page.companies.length && <p>No companies matched. Try fewer keywords.</p>}
      {page?.companies.map((company: ClayCompany, index) => {
        const leadId = saved[company.domain];
        return <div key={`${company.domain}-${index}`} className="rounded-lg border p-4 space-y-2">
          <h3 className="font-semibold">{company.name}</h3>
          <p className="text-sm text-muted-foreground">{[company.country, company.industry, company.size].filter(Boolean).join(" · ")}</p>
          <p className="text-sm">{company.domain}</p>
          <p className="text-sm text-muted-foreground line-clamp-3">{company.description}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={save.isPending || !!leadId || !company.domain || !company.country} onClick={() => save.mutate({ data: { company, kind: query?.kind ?? kind } })}>{leadId ? "Saved to leads" : "Save lead"}</Button>
            {leadId && <Button variant="outline" disabled={enrich.isPending} onClick={() => enrich.mutate({ data: { leadId } })}>Find contacts</Button>}
          </div>
          {leadId && contacts[leadId]?.length === 0 && <p>No matching HR or recruitment contacts found.</p>}
          {leadId && contacts[leadId]?.map((person, i) => <div key={i} className="rounded-lg bg-muted p-3 text-sm space-y-1">
            <p className="font-medium">{person.name} · {person.role}</p>
            <p>{person.email ?? "Email not provided by Clay"}</p>
            {person.linkedin.startsWith("https://") && <a href={person.linkedin} target="_blank" rel="noreferrer" className="text-primary underline">View contact source</a>}
            <div><Button size="sm" variant="secondary" disabled={contact.isPending} onClick={() => contact.mutate({ data: { leadId, ...person } })}>Use this contact</Button></div>
          </div>)}
        </div>;
      })}
      {page?.hasMore && query && <Button variant="outline" disabled={search.isPending} onClick={() => search.mutate({ data: { countries: query.countries, keywords: query.keywords, searchId: page.searchId } })}>Load more Clay leads</Button>}
    </CardContent>
  </Card>;
}
