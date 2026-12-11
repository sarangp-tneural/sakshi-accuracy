import { useCallback, useEffect, useState } from "react";
import { api, type AdminOverview, type AdminVideo } from "../../api";
import RecordingsTable from "../../components/admin/RecordingsTable";
import { useAdminActions } from "../../components/admin/useAdminActions";
import { LoadError, Spinner } from "../../components/ui/bits";
import { fmtBytes } from "../../lib/format";

/** Totals and what is recording right now (refreshed every 5 s). */
export default function Overview() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [rec, setRec] = useState<AdminVideo[]>([]);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api.adminOverview().then((o) => { setData(o); setErr(""); }).catch((e) => setErr(e.message));
    api.adminRecordings().then(setRec).catch(() => {});
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const actions = useAdminActions(load);
  const pct = data ? Math.round((data.used_bytes / Math.max(1, data.total_bytes)) * 100) : 0;

  return (
    <>
      <p className="small muted dsubtitle">Signed in as {data?.admin_email ?? "admin"} · updates every 5 s</p>
      {err && <LoadError message={err} onRetry={load} />}
      {!data && !err && <p><Spinner /> Loading…</p>}
      {data && (
        <div className="dcards">
          <div className="dcard"><span className="dlabel">Users</span><span className="dvalue">{data.users.length}</span></div>
          <div className="dcard"><span className="dlabel">Projects</span><span className="dvalue">{data.projects}</span></div>
          <div className="dcard"><span className="dlabel">Videos</span><span className="dvalue">{data.videos}<small className="muted"> · {fmtBytes(data.bytes)}</small></span></div>
          <div className="dcard"><span className="dlabel">Recording now</span><span className={`dvalue ${data.recording ? "bad" : ""}`}>{data.recording}</span></div>
          <div className="dcard"><span className="dlabel">Disk used</span><span className={`dvalue ${data.low ? "bad" : ""}`}>{pct}%<small className="muted"> · {fmtBytes(data.free_bytes)} free</small></span></div>
        </div>
      )}
      <section className="card stack" aria-label="Recording now">
        <h2>Recording now</h2>
        <RecordingsTable rows={rec} onStop={actions.stop} />
      </section>
      {actions.dialog}
    </>
  );
}
