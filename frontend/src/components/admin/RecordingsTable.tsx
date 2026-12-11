import { Link } from "react-router-dom";
import type { AdminVideo } from "../../api";
import { fmtDateTime } from "../../lib/format";
import { Button } from "../ui/bits";

export const statusClass = (v: AdminVideo) => (v.stalled ? "bad" : v.status);
export const statusText = (v: AdminVideo) => (v.stalled ? "stalled" : v.status);

/** What is recording (or waiting for its camera) right now, with a Stop button. */
export default function RecordingsTable({ rows, onStop }: { rows: AdminVideo[]; onStop: (v: AdminVideo) => void }) {
  if (rows.length === 0) return <p className="muted small" style={{ margin: 0 }}>Nothing is recording.</p>;
  return (
    <div className="scroll-x"><table className="table">
      <thead><tr><th>User</th><th>Project</th><th>Video</th><th>Camera</th><th>Started</th><th>Status</th><th /></tr></thead>
      <tbody>{rows.map((v) => (
        <tr key={v.id}>
          <td>{v.user_email}</td><td><Link to={`/admin/projects/${v.project_id}`}>{v.project_name}</Link></td><td>{v.name}</td><td>{v.camera_name ?? "—"}</td>
          <td className="nowrap">{fmtDateTime(v.recorded_at)}</td>
          <td><span className={`badge ${statusClass(v)}`}>{statusText(v)}</span></td>
          <td className="ar"><Button size="sm" variant="danger" onClick={() => onStop(v)}>Stop</Button></td>
        </tr>))}</tbody>
    </table></div>
  );
}
