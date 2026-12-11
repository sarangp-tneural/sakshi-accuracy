import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, type AdminProject } from "../../api";
import { useAdminActions } from "../../components/admin/useAdminActions";
import { useVideoList } from "../../components/admin/useVideoList";
import VideoFilters from "../../components/admin/VideoFilters";
import VideoTable from "../../components/admin/VideoTable";
import { Button, Crumbs, LoadError, Spinner } from "../../components/ui/bits";
import { fmtBytes } from "../../lib/format";

/** One project: its videos, newest first. */
export default function ProjectPage() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const [project, setProject] = useState<AdminProject | null>(null);
  const [err, setErr] = useState("");
  const fetcher = useCallback((f: Parameters<typeof api.adminVideos>[0]) => api.adminProjectVideos(id, f), [id]);
  const list = useVideoList(fetcher);
  const loadProject = useCallback(() => { api.adminProject(id).then(setProject).catch((e) => setErr(e.message)); }, [id]);
  useEffect(() => { loadProject(); }, [loadProject]);
  const actions = useAdminActions(() => { loadProject(); list.load(); });

  if (err) return <LoadError message={err} onRetry={loadProject} />;
  if (!project) return <p><Spinner /> Loading…</p>;
  return (
    <>
      <Crumbs items={[{ label: "Users", to: "/admin/users" }, { label: project.owner_email, to: `/admin/users/${project.owner_id}` }, { label: project.name }]} />
      <div className="dcards small-cards">
        <div className="dcard"><span className="dlabel">Videos</span><span className="dvalue">{project.videos}</span></div>
        <div className="dcard"><span className="dlabel">Recording now</span><span className={`dvalue ${project.recording ? "bad" : ""}`}>{project.recording}</span></div>
        <div className="dcard"><span className="dlabel">Marks</span><span className="dvalue">{project.marks}</span></div>
        <div className="dcard"><span className="dlabel">Files</span><span className="dvalue">{fmtBytes(project.bytes)}</span></div>
      </div>
      <section className="card stack" aria-label="Videos">
        <div className="row"><h2>Videos in {project.name}</h2><span className="spacer" />
          <Button variant="danger" onClick={() => actions.deleteProject(project, () => nav(`/admin/users/${project.owner_id}`))}>Delete project</Button></div>
        <VideoFilters search={list.search} setSearch={list.setSearch} status={list.status} setStatus={list.setStatus} />
        {list.err && <LoadError message={list.err} onRetry={list.load} />}
        {list.data ? <VideoTable data={list.data} picked={list.picked} setPicked={list.setPicked} showOwner={false} actions={actions} onPage={list.setPage} /> : !list.err && <Spinner />}
      </section>
      {actions.dialog}
    </>
  );
}
