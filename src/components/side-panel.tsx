import { Badge, Card, date } from "@/components/ui";
import { Thumb } from "@/components/thumb";
import { CopyLink, PrintButton } from "@/components/share-tools";
import { createShareLink, revokeShareLink } from "@/app/actions/simulation";

const STATUS_TONE: Record<string, "green" | "amber" | "red" | "gray" | "indigo"> = {
  done: "green",
  capped: "amber",
  failed: "red",
  cancelled: "gray",
  paused: "amber",
  preparing: "indigo",
  running: "indigo",
  aggregating: "indigo",
  diagnosing: "indigo",
};

export type SimProperties = {
  id: string;
  name: string;
  status: string;
  agentsPerRun: number;
  ownerName: string | null;
  audienceLine: string;
};

/** Right-hand Properties card: status, owner, run, agents, audience — the "at a glance" facts about this run. */
export function PropertiesPanel({ sim }: { sim: SimProperties }) {
  return (
    <Card title="Properties">
      <dl className="space-y-3 text-sm">
        <Row label="Status"><Badge tone={STATUS_TONE[sim.status] ?? "gray"}>{sim.status}</Badge></Row>
        {sim.ownerName ? <Row label="Owner">{sim.ownerName}</Row> : null}
        <Row label="Run">{sim.name}</Row>
        <Row label="Agents">{sim.agentsPerRun.toLocaleString("en-IN")}</Row>
        <Row label="Audience">{sim.audienceLine}</Row>
      </dl>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-faint">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-fg">{children}</dd>
    </div>
  );
}

export type FileEntry = { id: string; label: string; kind: string; url?: string; name: string };

/** Right-hand Files card: the ad creatives in this run, same thumbnails as the Artifacts tab, in miniature. */
export function FilesPanel({ files }: { files: FileEntry[] }) {
  if (!files.length) return null;
  return (
    <Card title="Files">
      <ul className="space-y-2">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-2.5">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-line [&>*]:h-full [&>*]:w-full">
              <Thumb url={f.url} kind={f.kind} name={f.name} size="sm" />
            </div>
            <span className="min-w-0 truncate text-sm text-fg">{f.label}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Right-hand Exports card: everything you can download or share for this run. */
export function ExportsPanel({
  simulationId,
  showResults,
  canShare,
  shareToken,
  shareExpiresAt,
}: {
  simulationId: string;
  showResults: boolean;
  canShare: boolean;
  shareToken: string | null;
  shareExpiresAt: string | null;
}) {
  const shareActive = Boolean(shareToken && shareExpiresAt && new Date(shareExpiresAt) > new Date());
  return (
    <Card title="Exports">
      <div className="space-y-3 text-sm">
        {showResults ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">PDF (print)</span>
            <PrintButton />
          </div>
        ) : null}
        {showResults ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Excel (.xlsx)</span>
            <a href={`/api/simulations/${simulationId}/export.xlsx`} className="font-medium text-indigo-600 hover:underline">
              Download
            </a>
          </div>
        ) : null}
        {showResults ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">PowerPoint (.pptx)</span>
            <a href={`/api/simulations/${simulationId}/export.pptx`} className="font-medium text-indigo-600 hover:underline">
              Download
            </a>
          </div>
        ) : null}
        {showResults ? (
          <div className="border-t border-line pt-3">
            {shareActive ? (
              <div className="space-y-2">
                <p className="text-xs text-faint">Share link (no login) until {date(shareExpiresAt)}.</p>
                <CopyLink path={`/share/${shareToken}`} />
                {canShare ? (
                  <form action={revokeShareLink}>
                    <input type="hidden" name="simulation_id" value={simulationId} />
                    <button className="text-xs font-medium text-red-600 hover:underline">Turn off link</button>
                  </form>
                ) : null}
              </div>
            ) : canShare ? (
              <form action={createShareLink}>
                <input type="hidden" name="simulation_id" value={simulationId} />
                <button className="text-xs font-medium text-indigo-600 hover:underline">Create share link</button>
              </form>
            ) : (
              <p className="text-xs text-faint">Your role can&apos;t create share links.</p>
            )}
          </div>
        ) : null}
        {!showResults ? <p className="text-xs text-faint">Exports appear once this run has results.</p> : null}
      </div>
    </Card>
  );
}
