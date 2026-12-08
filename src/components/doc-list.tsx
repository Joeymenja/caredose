import { Tag, Empty } from "@/components/ui";
import { DocIcon, ArchiveDocButton } from "@/components/documents";
import { DOC_CATEGORIES, expiryState, fmtSize } from "@/lib/documents";
import { fmtDate } from "@/lib/schedule";

type Doc = {
  id: string; title: string; category: string; mimeType: string; size: number; uploadedAt: Date; signedOn: Date | null; expiresAt: Date | null;
  note: string; archivedAt: Date | null; uploadedBy: { name: string }; archivedBy?: { name: string } | null;
};

/** A record's files, newest first, with expiry flags. */
export function DocList({ docs, canArchive, empty }: { docs: Doc[]; canArchive: boolean; empty: string }) {
  const current = docs.filter((d) => !d.archivedAt);
  const old = docs.filter((d) => d.archivedAt);
  return (
    <>
      {current.length === 0 ? <Empty>{empty}</Empty> : (
        <ul className="card divide-y divide-slate-200/70 p-0" data-doc-list>
          {current.map((d) => {
            const exp = expiryState(d.expiresAt);
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <DocIcon mime={d.mimeType} />
                <div className="min-w-0 flex-1">
                  <a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" className="font-medium text-slate-900 hover:underline">{d.title}</a>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <Tag>{DOC_CATEGORIES[d.category] ?? d.category}</Tag>
                    {exp && <Tag tone={exp.tone}>{exp.text}</Tag>}
                    {d.signedOn && <span>Signed {fmtDate(d.signedOn)}</span>}
                    {d.expiresAt && !exp && <span>Good until {fmtDate(d.expiresAt)}</span>}
                    <span>Added {fmtDate(d.uploadedAt)} by {d.uploadedBy.name}</span>
                    <span>{fmtSize(d.size)}</span>
                    {d.note && <span>· {d.note}</span>}
                  </div>
                </div>
                <a href={`/api/documents/${d.id}?download`} className="btn-text btn-sm">Download</a>
                {canArchive && <ArchiveDocButton id={d.id} />}
              </li>
            );
          })}
        </ul>
      )}
      {old.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">{old.length} archived</summary>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {old.map((d) => (
              <li key={d.id}><a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" className="underline">{d.title}</a> · archived {fmtDate(d.archivedAt!)}{d.archivedBy ? ` by ${d.archivedBy.name}` : ""}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
