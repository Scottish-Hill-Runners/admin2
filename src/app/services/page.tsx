import Link from "next/link";
import { ServiceAccessForm } from "@/components/service-access-form";
import { ServiceSteps } from "@/components/service-steps";
import { requireServicesAdmin } from "@/lib/services-auth";
import { getService, services } from "@/lib/services-catalog";
import { readServicesRegister, type ServiceAudit } from "@/lib/services-register";

export const dynamic = "force-dynamic";

function reviewStatus(date: string, today: string): string | null {
  if (date < today) return "Overdue";
  const days = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
  return days <= 30 ? "Due within 30 days" : null;
}

function snapshotText(snapshot: ServiceAudit["after"]) {
  return `${snapshot.holder} · ${snapshot.role} · ${snapshot.status} · reviewed ${snapshot.reviewed_on} · next ${snapshot.next_review_on}`;
}

export default async function ServicesPage() {
  await requireServicesAdmin();
  let register: Awaited<ReturnType<typeof readServicesRegister>> | null = null;
  try {
    register = await readServicesRegister();
  } catch (error) {
    console.error("Unable to load services register", error instanceof Error ? error.message : "unknown error");
  }
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London" }).format(new Date());
  const due = register?.access.filter((item) => item.status !== "removed" && reviewStatus(item.next_review_on, today)) ?? [];

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-6 py-10 md:px-12">
      <Link href="/" className="underline underline-offset-4">Review desk</Link>
      <header className="mt-8 border-b-2 border-[var(--ink)] pb-7">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--accent)]">Webmaster handbook</p>
        <h1 className="mt-2 text-4xl font-bold md:text-5xl">Services &amp; access</h1>
        <p className="mt-4 max-w-3xl leading-relaxed">
          Find SHR&apos;s service accounts, record who has access and follow the maintenance checklists.
          Details are manually maintained and must be confirmed with each provider.
        </p>
      </header>

      <section aria-labelledby="review-heading" className="mt-8 border border-[var(--ink)] bg-white/50 p-5">
        <h2 id="review-heading" className="text-xl font-bold">Access reviews</h2>
        {!register ? (
          <p role="alert" className="mt-3 font-bold text-red-800">
            The access register is unavailable. Check the Services database configuration; the directory below is still available.
          </p>
        ) : due.length ? (
          <ul className="mt-3 space-y-2">
            {due.map((item) => (
              <li key={item.id}>
                <a className="underline underline-offset-4" href={`#${item.service_id}`}>{getService(item.service_id)?.name ?? item.service_id}</a>
                {" — "}{item.holder}: <strong>{reviewStatus(item.next_review_on, today)}</strong> ({item.next_review_on})
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">No access reviews are due within 30 days. Services without records still need checking.</p>
        )}
        <p className="mt-3 text-sm">Do not enter passwords, API keys, tokens, recovery codes or deploy-hook URLs here.</p>
        <p className="mt-3 text-sm">Confirm the live configuration and use an approved secure credential store. If a credential is exposed, revoke it promptly rather than waiting for routine rotation.</p>
      </section>

      <section aria-labelledby="directory-heading" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="directory-heading" className="text-2xl font-bold">Service directory</h2>
          <p className="text-sm">{services.length} services</p>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {services.map((service) => {
            const records = register?.access.filter((item) => item.service_id === service.id) ?? [];
            return (
              <article id={service.id} key={service.id} className="scroll-mt-6 border border-[var(--line)] bg-white/60 p-5">
                <h3 className="text-xl font-bold">
                  { service.url ? (
                    <a href={service.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block font-bold underline underline-offset-4">{service.name}</a>
                  ) : (
                    <span className="mt-3 inline-block font-bold">{service.name}</span>
                  )}
                </h3>
                <p className="mt-2">{service.purpose}</p>
                <details className="mt-4 border-t border-[var(--line)] pt-3">
                  <summary className="cursor-pointer font-bold">Notes</summary>
                  <ServiceSteps markdown={service.notes} />
                </details>
                {register && (
                  <details className="mt-4 border-t border-[var(--line)] pt-3">
                    <summary className="cursor-pointer font-bold">Access register ({records.length})</summary>
                    {records.length === 0 && <p className="mt-3 text-sm">No records yet. Access has not been verified.</p>}
                    {records.map((record) => (
                      <details key={record.id} className="mt-3 border border-[var(--line)] p-3">
                        <summary className="cursor-pointer">
                          <strong>{record.holder}</strong> — {record.role} ({record.status})
                          {record.status !== "removed" && reviewStatus(record.next_review_on, today) && (
                            <span className="font-bold text-red-800"> · {reviewStatus(record.next_review_on, today)}</span>
                          )}
                        </summary>
                        <ServiceAccessForm serviceId={service.id} record={record} />
                      </details>
                    ))}
                    <details className="mt-3">
                      <summary className="cursor-pointer font-bold underline underline-offset-4">Add an access record</summary>
                      <ServiceAccessForm serviceId={service.id} />
                    </details>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      </section>
      {register && (
        <section aria-labelledby="audit-heading" className="mt-10 border-t-2 border-[var(--ink)] pt-6">
          <h2 id="audit-heading" className="text-2xl font-bold">Recent register changes</h2>
          <p className="mt-2 text-sm">Latest 50 changes. This is an administrative history, not a tamper-proof security log.</p>
          {register.audit.length === 0 ? <p className="mt-3">No changes recorded yet.</p> : (
            <ol className="mt-4 space-y-3">
              {register.audit.map((entry) => (
                <li key={entry.id} className="border border-[var(--line)] bg-white/50 p-3 text-sm">
                  <p><strong>{entry.actor}</strong> {entry.action} an access record for {getService(entry.service_id)?.name ?? entry.service_id} · <time dateTime={entry.changed_at}>{entry.changed_at}</time></p>
                  {entry.before && <p className="mt-2">Before: {snapshotText(entry.before)}</p>}
                  <p className="mt-1">After: {snapshotText(entry.after)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
