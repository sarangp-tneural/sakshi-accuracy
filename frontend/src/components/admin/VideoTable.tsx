import { Link } from "react-router-dom";
import type { AdminVideo, AdminVideos } from "../../api";
import { fmtBytes, fmtDateTime } from "../../lib/format";
import { Button } from "../ui/bits";
import { statusClass, statusText } from "./RecordingsTable";

const isActive = (v: AdminVideo) => v.status === "recording" || v.status === "connecting";
const hasFile = (v: AdminVideo) => !v.files_removed && v.bytes > 0;

interface Actions { stop: (v: AdminVideo) => void; deleteFiles: (ids: number[], then?: () => void) => void; deleteVideo: (v: AdminVideo) => void }

/** A page of videos (newest first) with select-and-delete-files and per-row actions. `showOwner` adds the user and project columns. */
export default function VideoTable({ data, picked, setPicked, showOwner, actions, onPage }:
  { data: AdminVideos; picked: Set<number>; setPicked: (s: Set<number>) => void; showOwner: boolean; actions: Actions; onPage: (p: number) => void }) {
  const selectable = data.items.filter(hasFile);
  const toggle = (id: number, on: boolean) => { const n = new Set(picked); if (on) n.add(id); else n.delete(id); setPicked(n); };
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  return (
    <>
      <div className="row">
        <Button size="sm" variant="danger" disabled={picked.size === 0} onClick={() => actions.deleteFiles([...picked], () => setPicked(new Set()))}>Delete files of selected ({picked.size})</Button>
        <span className="spacer" />
        <span className="small muted">{data.total} video{data.total === 1 ? "" : "s"}</span>
      </div>
      {data.items.length === 0 ? <p className="muted small">No videos.</p> : (
        <div className="scroll-x"><table className="table">
          <thead><tr>
            <th style={{ width: 32 }}><input type="checkbox" aria-label="Select all with files" checked={selectable.length > 0 && selectable.every((v) => picked.has(v.id))}
              onChange={(e) => setPicked(e.target.checked ? new Set(selectable.map((v) => v.id)) : new Set())} /></th>
            <th>Video</th>{showOwner && <><th>User</th><th>Project</th></>}<th>Recorded</th><th>Status</th><th className="ar">Marks</th><th className="ar">Size</th><th />
          </tr></thead>
          <tbody>{data.items.map((v) => (
            <tr key={v.id}>
              <td><input type="checkbox" aria-label={`Select ${v.name}`} disabled={!hasFile(v)} checked={picked.has(v.id)} onChange={(e) => toggle(v.id, e.target.checked)} /></td>
              <td>{v.name}{v.camera_name && <span className="muted small"> · {v.camera_name}</span>}</td>
              {showOwner && <><td><Link to={`/admin/users?q=${encodeURIComponent(v.user_email)}`}>{v.user_email}</Link></td><td><Link to={`/admin/projects/${v.project_id}`}>{v.project_name}</Link></td></>}
              <td className="nowrap">{fmtDateTime(v.recorded_at)}</td>
              <td><span className={`badge ${statusClass(v)}`}>{statusText(v)}</span></td>
              <td className="ar">{v.marks}</td>
              <td className="ar nowrap">{v.files_removed ? <span className="muted">file deleted</span> : fmtBytes(v.bytes)}</td>
              <td className="ar nowrap">
                {isActive(v) && <Button size="sm" onClick={() => actions.stop(v)}>Stop</Button>}{" "}
                {hasFile(v) && !isActive(v) && <Button size="sm" onClick={() => actions.deleteFiles([v.id])}>Delete file</Button>}{" "}
                <Button size="sm" variant="danger" onClick={() => actions.deleteVideo(v)}>Delete</Button>
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
      {pages > 1 && (
        <div className="row"><Button size="sm" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</Button>
          <span className="small muted">Page {data.page} of {pages}</span>
          <Button size="sm" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</Button></div>)}
    </>
  );
}
