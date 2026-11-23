import { useCallback, useEffect, useState } from "react";
import { api, personCropUrl, type PersonCrop } from "../api";
import { fmtTime } from "../lib/format";
import { ConfirmDialog, Modal } from "./ui/Modal";
import { Button, Spinner } from "./ui/bits";
import { useToast } from "./ui/Toast";

type Ask = { kind: "one"; crop: PersonCrop } | { kind: "video" } | null;

/** Every saved picture of a person in this project, including those whose video was deleted. Pictures stay until deleted here. */
export default function PeopleDialog({ projectId, videoId, onClose, onChanged }: { projectId: number; videoId: number; onClose: () => void; onChanged: () => void }) {
  const [crops, setCrops] = useState<PersonCrop[] | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const reload = useCallback(() => api.projectPersonCrops(projectId).then(setCrops).catch((e) => { toast.error(e); setCrops([]); }), [projectId, toast]);
  useEffect(() => { void reload(); }, [reload]);

  const mine = (crops ?? []).filter((c) => c.video_id === videoId).length;
  async function confirm() {
    if (!ask) return;
    setBusy(true);
    try {
      if (ask.kind === "one") await api.deletePersonCrop(ask.crop.id); else await api.deleteVideoPersonCrops(videoId);
      toast.success(ask.kind === "one" ? "Picture deleted" : "This video's pictures deleted");
      setAsk(null); await reload(); onChanged();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  return (
    <Modal title="People" onClose={onClose} wide>
      <p className="muted small" style={{ margin: 0 }}>Pictures of the person behind each mark. They stay when a mark or a video is deleted, until you delete them here.</p>
      {crops === null && <p><Spinner label="Loading" /> Loading…</p>}
      {crops !== null && crops.length === 0 && <p className="muted">No pictures yet.</p>}
      {crops !== null && crops.length > 0 && (
        <div className="people-grid">
          {crops.map((c) => (
            <figure key={c.id} className="people-item">
              <img src={personCropUrl(c.id)} alt="" loading="lazy" />
              <figcaption className="small">
                <b>{c.marking_label ?? (c.direction ? c.direction.toUpperCase() : "Mark")}</b> · <span className="num">{fmtTime(c.time_s)}</span>
                <div className="muted" title={c.video_name}>{c.video_id === null ? <><span className="vremoved">video deleted</span> {c.video_name}</> : c.video_id === videoId ? "this video" : c.video_name}</div>
                <div className="muted">{c.source === "auto" ? "found by the computer" : c.overridden ? "chosen by you" : "confirmed by you"}</div>
              </figcaption>
              <Button size="sm" variant="ghost" aria-label="Delete this picture" onClick={() => setAsk({ kind: "one", crop: c })}>Delete</Button>
            </figure>
          ))}
        </div>
      )}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <Button variant="danger" disabled={mine === 0} onClick={() => setAsk({ kind: "video" })}>Delete this video's pictures ({mine})</Button>
        <Button onClick={onClose}>Close</Button>
      </div>
      {ask && (
        <ConfirmDialog title="Delete picture" danger confirmLabel={busy ? "Deleting…" : "Delete"} onCancel={() => setAsk(null)} onConfirm={() => { if (!busy) void confirm(); }}
          message={ask.kind === "one" ? "Delete this picture? The mark and the video are not touched. This cannot be undone." : `Delete the ${mine} picture${mine === 1 ? "" : "s"} of this video? The marks and the video are not touched. This cannot be undone.`} />
      )}
    </Modal>
  );
}
