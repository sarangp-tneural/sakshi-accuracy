import { useCallback, useEffect, useState } from "react";
import { api, type CountingSession } from "../../api";
import { countUrl } from "../../lib/compare";
import { fmtDateShort } from "../../lib/format";
import { ROLE_LABEL } from "../SessionRoles";
import { Button } from "../ui/bits";
import { ConfirmDialog } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useNavigate } from "react-router-dom";

/** Saved "Counting sessions": cameras that were counted together, so the work can be continued later. */
export default function SessionRows({ projectId, refreshKey }: { projectId: number; refreshKey?: unknown }) {
  const toast = useToast();
  const nav = useNavigate();
  const [items, setItems] = useState<CountingSession[]>([]);
  const [del, setDel] = useState<CountingSession | null>(null);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const load = useCallback(() => { api.sessions(projectId).then(setItems).catch(() => {}); }, [projectId]);
  useEffect(() => { load(); }, [load, refreshKey]);
  if (!items.length) return null;

  const rename = async () => {
    if (!editing) return;
    const name = editing.name.trim();
    setEditing(null);
    if (!name) return;
    try { await api.patchSession(editing.id, { name }); load(); } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    if (!del) return;
    const s = del; setDel(null);
    try { await api.deleteSession(s.id); toast.info("Session removed. The videos and their marks are untouched."); load(); } catch (e) { toast.error(e); }
  };

  return (
    <div className="card sessions">
      <h3 style={{ margin: "0 0 8px" }}>Counting sessions</h3>
      <div className="stack">
        {items.map((s) => {
          const usable = s.videos.filter((v) => !v.video_removed_at && (v.status === "ready" || v.status === "partial"));
          return (
            <div key={s.id} className="row session-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                {editing?.id === s.id ? (
                  <input autoFocus value={editing.name} aria-label="Session name" onChange={(e) => setEditing({ id: s.id, name: e.target.value })}
                    onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setEditing(null); }} />
                ) : (
                  <strong title="Click to rename" style={{ cursor: "text" }} onClick={() => setEditing({ id: s.id, name: s.name })}>{s.name}</strong>
                )}
                <span className="small muted"> · {fmtDateShort(s.updated_at)}</span>
                <div className="row small" style={{ flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                  {s.videos.map((v) => (
                    <span key={v.video_id} className={`role role-${v.role}`} title={v.video_removed_at ? "Video file removed" : undefined}>
                      <span className="role-name">{v.camera_name ?? v.name}</span> {ROLE_LABEL[v.role]} · {v.mark_in} in, {v.mark_out} out
                    </span>
                  ))}
                </div>
              </div>
              <Button size="sm" variant="primary" disabled={usable.length < 2} onClick={() => nav(countUrl(usable.map((v) => v.video_id)))}
                title={usable.length < 2 ? "At least two of its videos must be ready" : "Open the cameras together again"}>Continue</Button>
              <Button size="sm" variant="ghost" onClick={() => setDel(s)} aria-label={`Remove ${s.name}`}>Remove</Button>
            </div>
          );
        })}
      </div>
      {del && <ConfirmDialog title="Remove this counting session?" confirmLabel="Remove" danger onConfirm={remove} onCancel={() => setDel(null)}
        message="Only the saved group is removed (camera roles and alignment). The videos, marks and people stay." />}
    </div>
  );
}
