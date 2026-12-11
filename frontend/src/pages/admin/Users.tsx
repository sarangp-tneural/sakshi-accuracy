import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type AdminOverview, type AdminUser } from "../../api";
import UserDialog from "../../components/admin/UserDialog";
import { useAdminActions } from "../../components/admin/useAdminActions";
import { Button, LoadError, Spinner } from "../../components/ui/bits";
import { fmtBytes, fmtDateTime } from "../../lib/format";

/** All users: add, edit, delete, and open one to see their projects. */
export default function Users() {
  const [params] = useSearchParams();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [dialog, setDialog] = useState<{ user?: AdminUser } | null>(null);
  const load = useCallback(() => { api.adminOverview().then((o) => { setData(o); setErr(""); }).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { load(); }, [load]);
  const actions = useAdminActions(load);
  const users = (data?.users ?? []).filter((u) => u.email.includes(q.trim().toLowerCase()));

  return (
    <section className="card stack" aria-label="Users">
      <div className="row">
        <h2>Users</h2><span className="spacer" />
        <input type="search" className="dsearch" placeholder="Search by email" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="primary" onClick={() => setDialog({})}>Add user</Button>
      </div>
      {err && <LoadError message={err} onRetry={load} />}
      {!data && !err && <p><Spinner /> Loading…</p>}
      {data && (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>Email</th><th className="ar">Projects</th><th className="ar">Videos</th><th className="ar">Recording</th><th className="ar">Files</th><th>Last activity</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><Link to={`/admin/users/${u.id}`}>{u.email}</Link></td>
                <td className="ar">{u.projects}</td><td className="ar">{u.videos}</td>
                <td className="ar">{u.recording ? <span className="badge recording">{u.recording}</span> : 0}</td>
                <td className="ar">{fmtBytes(u.bytes)}</td><td className="nowrap">{fmtDateTime(u.last_activity_at)}</td>
                <td className="ar nowrap"><Button size="sm" onClick={() => setDialog({ user: u })}>Edit</Button> <Button size="sm" variant="danger" onClick={() => actions.deleteUser(u)}>Delete</Button></td>
              </tr>))}
            {users.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: "center" }}>No users{q ? " match" : ""}.</td></tr>}
          </tbody>
        </table></div>
      )}
      {dialog && <UserDialog user={dialog.user} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
      {actions.dialog}
    </section>
  );
}
