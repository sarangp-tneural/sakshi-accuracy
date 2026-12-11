import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type AdminProject, type AdminUser } from "../../api";
import UserDialog from "../../components/admin/UserDialog";
import { useAdminActions } from "../../components/admin/useAdminActions";
import { Button, Crumbs, LoadError, Spinner } from "../../components/ui/bits";
import { fmtBytes, fmtDateTime } from "../../lib/format";

/** One user: their totals and projects. */
export default function UserPage() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [projects, setProjects] = useState<AdminProject[] | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState(false);
  const load = useCallback(() => {
    api.adminUser(id).then(setUser).catch((e) => setErr(e.message));
    api.adminUserProjects(id).then(setProjects).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const actions = useAdminActions(load);

  if (err) return <LoadError message={err} onRetry={load} />;
  if (!user || !projects) return <p><Spinner /> Loading…</p>;
  return (
    <>
      <Crumbs items={[{ label: "Users", to: "/admin/users" }, { label: user.email }]} />
      <div className="dcards small-cards">
        <div className="dcard"><span className="dlabel">Projects</span><span className="dvalue">{user.projects}</span></div>
        <div className="dcard"><span className="dlabel">Videos</span><span className="dvalue">{user.videos}</span></div>
        <div className="dcard"><span className="dlabel">Recording now</span><span className={`dvalue ${user.recording ? "bad" : ""}`}>{user.recording}</span></div>
        <div className="dcard"><span className="dlabel">Files</span><span className="dvalue">{fmtBytes(user.bytes)}</span></div>
      </div>
      <section className="card stack" aria-label="Projects">
        <div className="row"><h2>Projects of {user.email}</h2><span className="spacer" />
          <Link className="btn" to={`/admin/videos?user=${user.id}`}>All their videos</Link>
          <Button onClick={() => setEdit(true)}>Edit user</Button>
          <Button variant="danger" onClick={() => actions.deleteUser(user, () => nav("/admin/users"))}>Delete user</Button></div>
        {projects.length === 0 ? <p className="muted small" style={{ margin: 0 }}>No projects.</p> : (
          <div className="scroll-x"><table className="table">
            <thead><tr><th>Project</th><th className="ar">Videos</th><th className="ar">Recording</th><th className="ar">Marks</th><th className="ar">Files</th><th>Last activity</th><th /></tr></thead>
            <tbody>{projects.map((p) => (
              <tr key={p.id}>
                <td><Link to={`/admin/projects/${p.id}`}>{p.name}</Link></td>
                <td className="ar">{p.videos}</td><td className="ar">{p.recording || 0}</td><td className="ar">{p.marks}</td><td className="ar">{fmtBytes(p.bytes)}</td>
                <td className="nowrap">{fmtDateTime(p.last_activity_at)}</td>
                <td className="ar"><Button size="sm" variant="danger" onClick={() => actions.deleteProject(p)}>Delete project</Button></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
      {edit && <UserDialog user={user} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load(); }} />}
      {actions.dialog}
    </>
  );
}
