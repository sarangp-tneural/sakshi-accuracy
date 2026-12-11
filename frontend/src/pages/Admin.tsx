import { Fragment, useCallback, useEffect, useState } from "react";
import { api, type AdminOverview, type AdminProject, type AdminUser, type AdminVideo, type AdminVideos } from "../api";
import UserDialog from "../components/admin/UserDialog";
import { Button, LoadError, Spinner } from "../components/ui/bits";
import { ConfirmDialog } from "../components/ui/Modal";
import { useToast } from "../components/ui/Toast";
import { fmtBytes, fmtDateTime } from "../lib/format";

interface Ask { title: string; message: React.ReactNode; label: string; run: () => Promise<void> }

const statusClass = (v: AdminVideo) => (v.stalled ? "bad" : v.status);

/** Admin panel: every user, their projects and videos, what is recording now, and the power to delete files, videos, projects and users. */
export default function Admin() {
  const toast = useToast();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [rec, setRec] = useState<AdminVideo[]>([]);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [openUser, setOpenUser] = useState<number | null>(null);
  const [projects, setProjects] = useState<AdminProject[] | null>(null);
  const [openProject, setOpenProject] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [videos, setVideos] = useState<AdminVideos | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<{ user?: AdminUser } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTop = useCallback(() => {
    api.adminOverview().then((o) => { setData(o); setErr(""); }).catch((e) => setErr(e.message));
    api.adminRecordings().then(setRec).catch(() => {});
  }, []);
  const loadProjects = useCallback(() => { if (openUser !== null) api.adminUserProjects(openUser).then(setProjects).catch((e) => setErr(e.message)); }, [openUser]);
  const loadVideos = useCallback(() => { if (openProject !== null) api.adminProjectVideos(openProject, page).then(setVideos).catch((e) => setErr(e.message)); }, [openProject, page]);
  const reload = useCallback(() => { loadTop(); loadProjects(); loadVideos(); setPicked(new Set()); }, [loadTop, loadProjects, loadVideos]);

  useEffect(() => { loadTop(); const t = setInterval(loadTop, 5000); return () => clearInterval(t); }, [loadTop]);
  useEffect(() => { setProjects(null); setOpenProject(null); if (openUser !== null) loadProjects(); }, [openUser, loadProjects]);
  useEffect(() => { setVideos(null); setPicked(new Set()); if (openProject !== null) loadVideos(); }, [openProject, page, loadVideos]);

  async function confirm() {
    if (!ask) return;
    setBusy(true);
    try { await ask.run(); } catch (e) { toast.error(e); } finally { setBusy(false); setAsk(null); reload(); }
  }
  const stop = (v: AdminVideo) => api.adminStop(v.id).then(() => { toast.success(`Stopped ${v.name}`); reload(); }).catch(toast.error);

  const users = (data?.users ?? []).filter((u) => u.email.includes(q.trim().toLowerCase()));
  const pct = data ? Math.round((data.used_bytes / Math.max(1, data.total_bytes)) * 100) : 0;

  const deleteFiles = (ids: number[]) => setAsk({
    title: "Delete video files", label: "Delete files",
    message: <>Delete the video files of {ids.length} video{ids.length === 1 ? "" : "s"}? The videos, their marks and Sakshi results stay, but the footage is gone for good.</>,
    run: async () => { const r = await api.adminRemoveFiles(ids); toast.success(`Freed ${fmtBytes(r.freed_bytes)}${r.skipped.length ? `, ${r.skipped.length} skipped (${r.skipped[0].reason})` : ""}`); },
  });
  const deleteVideo = (v: AdminVideo) => setAsk({
    title: "Delete video", label: "Delete video",
    message: <>Delete <b>{v.name}</b> completely: its file, its {v.marks} mark{v.marks === 1 ? "" : "s"} and its results? This cannot be undone.</>,
    run: async () => { await api.adminDeleteVideo(v.id); toast.success("Video deleted"); },
  });
  const deleteProject = (p: AdminProject) => setAsk({
    title: "Delete project", label: "Delete project",
    message: <>Delete project <b>{p.name}</b> with its {p.videos} video{p.videos === 1 ? "" : "s"} ({fmtBytes(p.bytes)}), marks, cameras and people pictures? This cannot be undone.</>,
    run: async () => { await api.adminDeleteProject(p.id); toast.success("Project deleted"); setOpenProject(null); },
  });
  const deleteUser = (u: AdminUser) => setAsk({
    title: "Delete user", label: "Delete user and all data",
    message: <>Delete <b>{u.email}</b> with all {u.projects} project{u.projects === 1 ? "" : "s"}, {u.videos} video{u.videos === 1 ? "" : "s"} ({fmtBytes(u.bytes)}) and everything in them? This cannot be undone.</>,
    run: async () => { await api.adminDeleteUser(u.id); toast.success("User deleted"); setOpenUser(null); },
  });

  const allOnPage = videos?.items.filter((v) => !v.files_removed && v.bytes > 0) ?? [];
  const toggle = (id: number, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  return (
    <main className="page wide dash admin">
      <div className="row ptitle">
        <div><h1>Admin</h1><p className="small muted dsubtitle">Signed in as {data?.admin_email ?? "admin"} · updates every 5 s</p></div>
        <span className="spacer" />
        <Button variant="primary" onClick={() => setDialog({})}>Add user</Button>
      </div>
      {err && <LoadError message={err} onRetry={reload} />}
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
        {rec.length === 0 ? <p className="muted small" style={{ margin: 0 }}>Nothing is recording.</p> : (
          <div className="scroll-x"><table className="table">
            <thead><tr><th>User</th><th>Project</th><th>Video</th><th>Camera</th><th>Started</th><th>Status</th><th /></tr></thead>
            <tbody>{rec.map((v) => (
              <tr key={v.id}>
                <td>{v.user_email}</td><td>{v.project_name}</td><td>{v.name}</td><td>{v.camera_name ?? "—"}</td><td className="nowrap">{fmtDateTime(v.recorded_at)}</td>
                <td><span className={`badge ${statusClass(v)}`}>{v.stalled ? "stalled" : v.status}</span></td>
                <td className="ar"><Button size="sm" variant="danger" onClick={() => void stop(v)}>Stop</Button></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card stack" aria-label="Users">
        <div className="row"><h2>Users</h2><span className="spacer" />
          <input type="search" className="dsearch" placeholder="Search by email" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="scroll-x"><table className="table admin-users">
          <thead><tr><th>Email</th><th className="ar">Projects</th><th className="ar">Videos</th><th className="ar">Recording</th><th className="ar">Files</th><th>Last activity</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <Fragment key={u.id}>
                <tr className={`arow${openUser === u.id ? " open" : ""}`}>
                  <td><button className="linkbtn" aria-expanded={openUser === u.id} onClick={() => setOpenUser(openUser === u.id ? null : u.id)}>{openUser === u.id ? "▾" : "▸"} {u.email}</button></td>
                  <td className="ar">{u.projects}</td><td className="ar">{u.videos}</td>
                  <td className="ar">{u.recording ? <span className="badge recording">{u.recording}</span> : 0}</td>
                  <td className="ar">{fmtBytes(u.bytes)}</td><td className="nowrap">{fmtDateTime(u.last_activity_at)}</td>
                  <td className="ar nowrap"><Button size="sm" onClick={() => setDialog({ user: u })}>Edit</Button> <Button size="sm" variant="danger" onClick={() => deleteUser(u)}>Delete</Button></td>
                </tr>
                {openUser === u.id && (
                  <tr><td colSpan={7} className="nested">
                    {!projects ? <Spinner /> : projects.length === 0 ? <p className="muted small">No projects.</p> : (
                      <table className="table">
                        <thead><tr><th>Project</th><th className="ar">Videos</th><th className="ar">Recording</th><th className="ar">Marks</th><th className="ar">Files</th><th>Last activity</th><th /></tr></thead>
                        <tbody>{projects.map((p) => (
                          <Fragment key={p.id}>
                            <tr className={`arow${openProject === p.id ? " open" : ""}`}>
                              <td><button className="linkbtn" aria-expanded={openProject === p.id} onClick={() => { setPage(1); setOpenProject(openProject === p.id ? null : p.id); }}>{openProject === p.id ? "▾" : "▸"} {p.name}</button></td>
                              <td className="ar">{p.videos}</td><td className="ar">{p.recording || 0}</td><td className="ar">{p.marks}</td><td className="ar">{fmtBytes(p.bytes)}</td>
                              <td className="nowrap">{fmtDateTime(p.last_activity_at)}</td>
                              <td className="ar"><Button size="sm" variant="danger" onClick={() => deleteProject(p)}>Delete project</Button></td>
                            </tr>
                            {openProject === p.id && (
                              <tr><td colSpan={7} className="nested">
                                {!videos ? <Spinner /> : videos.items.length === 0 ? <p className="muted small">No videos.</p> : (
                                  <>
                                    <div className="row">
                                      <Button size="sm" variant="danger" disabled={picked.size === 0} onClick={() => deleteFiles([...picked])}>Delete files of selected ({picked.size})</Button>
                                      <span className="spacer" />
                                      <span className="small muted">{videos.total} video{videos.total === 1 ? "" : "s"}</span>
                                    </div>
                                    <table className="table">
                                      <thead><tr>
                                        <th style={{ width: 32 }}><input type="checkbox" aria-label="Select all with files" checked={allOnPage.length > 0 && allOnPage.every((v) => picked.has(v.id))}
                                          onChange={(e) => setPicked(e.target.checked ? new Set(allOnPage.map((v) => v.id)) : new Set())} /></th>
                                        <th>Video</th><th>Recorded</th><th>Status</th><th className="ar">Marks</th><th className="ar">Size</th><th /></tr></thead>
                                      <tbody>{videos.items.map((v) => (
                                        <tr key={v.id}>
                                          <td><input type="checkbox" aria-label={`Select ${v.name}`} disabled={v.files_removed || v.bytes === 0} checked={picked.has(v.id)} onChange={(e) => toggle(v.id, e.target.checked)} /></td>
                                          <td>{v.name}{v.camera_name && <span className="muted small"> · {v.camera_name}</span>}</td>
                                          <td className="nowrap">{fmtDateTime(v.recorded_at)}</td>
                                          <td><span className={`badge ${statusClass(v)}`}>{v.stalled ? "stalled" : v.status}</span></td>
                                          <td className="ar">{v.marks}</td>
                                          <td className="ar">{v.files_removed ? <span className="muted">file deleted</span> : fmtBytes(v.bytes)}</td>
                                          <td className="ar nowrap">
                                            {(v.status === "recording" || v.status === "connecting") && <Button size="sm" onClick={() => void stop(v)}>Stop</Button>}{" "}
                                            {!v.files_removed && v.bytes > 0 && !(v.status === "recording" || v.status === "connecting") && <Button size="sm" onClick={() => deleteFiles([v.id])}>Delete file</Button>}{" "}
                                            <Button size="sm" variant="danger" onClick={() => deleteVideo(v)}>Delete</Button>
                                          </td>
                                        </tr>))}</tbody>
                                    </table>
                                    {videos.total > videos.page_size && (
                                      <div className="row"><Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                                        <span className="small muted">Page {page} of {Math.ceil(videos.total / videos.page_size)}</span>
                                        <Button size="sm" disabled={page * videos.page_size >= videos.total} onClick={() => setPage(page + 1)}>Next</Button></div>)}
                                  </>
                                )}
                              </td></tr>
                            )}
                          </Fragment>))}</tbody>
                      </table>
                    )}
                  </td></tr>
                )}
              </Fragment>
            ))}
            {data && users.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: "center" }}>No users{q ? " match" : ""}.</td></tr>}
          </tbody>
        </table></div>
      </section>

      {dialog && <UserDialog user={dialog.user} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); reload(); }} />}
      {ask && <ConfirmDialog danger title={ask.title} message={ask.message} confirmLabel={busy ? "Working…" : ask.label} onConfirm={() => void confirm()} onCancel={() => setAsk(null)} />}
    </main>
  );
}
