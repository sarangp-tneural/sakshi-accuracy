import { useState, type ReactNode } from "react";
import { api, type AdminProject, type AdminUser, type AdminVideo } from "../../api";
import { ConfirmDialog } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { fmtBytes } from "../../lib/format";

interface Ask { title: string; message: ReactNode; label: string; run: () => Promise<void> }
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Every admin action (stop, delete files / video / project / user) with its confirmation dialog, shared by the admin pages.
 *  `onChanged` runs after any action so the page reloads; `dialog` must be rendered once by the page. */
export function useAdminActions(onChanged: () => void) {
  const toast = useToast();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!ask) return;
    setBusy(true);
    try { await ask.run(); } catch (e) { toast.error(e); } finally { setBusy(false); setAsk(null); onChanged(); }
  }

  return {
    stop: (v: AdminVideo) => api.adminStop(v.id).then(() => { toast.success(`Stopped ${v.name}`); onChanged(); }).catch(toast.error),
    deleteFiles: (ids: number[], then?: () => void) => setAsk({
      title: "Delete video files", label: "Delete files",
      message: <>Delete the video files of {plural(ids.length, "video")}? The videos, their marks and Sakshi results stay, but the footage is gone for good.</>,
      run: async () => {
        const r = await api.adminRemoveFiles(ids);
        toast.success(`Freed ${fmtBytes(r.freed_bytes)}${r.skipped.length ? `, ${r.skipped.length} skipped (${r.skipped[0].reason})` : ""}`);
        then?.();
      },
    }),
    deleteVideo: (v: AdminVideo) => setAsk({
      title: "Delete video", label: "Delete video",
      message: <>Delete <b>{v.name}</b> completely: its file, its {plural(v.marks, "mark")} and its results? This cannot be undone.</>,
      run: async () => { await api.adminDeleteVideo(v.id); toast.success("Video deleted"); },
    }),
    deleteProject: (p: AdminProject, then?: () => void) => setAsk({
      title: "Delete project", label: "Delete project",
      message: <>Delete project <b>{p.name}</b> with its {plural(p.videos, "video")} ({fmtBytes(p.bytes)}), marks, cameras and people pictures? This cannot be undone.</>,
      run: async () => { await api.adminDeleteProject(p.id); toast.success("Project deleted"); then?.(); },
    }),
    deleteUser: (u: AdminUser, then?: () => void) => setAsk({
      title: "Delete user", label: "Delete user and all data",
      message: <>Delete <b>{u.email}</b> with all {plural(u.projects, "project")}, {plural(u.videos, "video")} ({fmtBytes(u.bytes)}) and everything in them? This cannot be undone.</>,
      run: async () => { await api.adminDeleteUser(u.id); toast.success("User deleted"); then?.(); },
    }),
    dialog: ask && <ConfirmDialog danger title={ask.title} message={ask.message} confirmLabel={busy ? "Working…" : ask.label} onConfirm={() => void confirm()} onCancel={() => setAsk(null)} />,
  };
}
