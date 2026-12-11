import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { useAdminActions } from "../../components/admin/useAdminActions";
import { useVideoList } from "../../components/admin/useVideoList";
import VideoFilters from "../../components/admin/VideoFilters";
import VideoTable from "../../components/admin/VideoTable";
import { LoadError, Spinner } from "../../components/ui/bits";

/** Every video of every user, newest first. */
export default function AllVideos() {
  const [params, setParams] = useSearchParams();
  const userId = Number(params.get("user")) || null;
  const [users, setUsers] = useState<{ id: number; email: string }[]>([]);
  useEffect(() => { api.adminOverview().then((o) => setUsers(o.users)).catch(() => {}); }, []);
  const list = useVideoList(api.adminVideos, { user_id: userId });
  const actions = useAdminActions(list.load);

  return (
    <section className="card stack" aria-label="All videos">
      <div className="row"><h2>All videos</h2><span className="small muted">newest first</span></div>
      <VideoFilters search={list.search} setSearch={list.setSearch} status={list.status} setStatus={list.setStatus}>
        <div className="field"><label htmlFor="av-user">User</label>
          <select id="av-user" value={userId ?? ""} onChange={(e) => { list.setPage(1); setParams(e.target.value ? { user: e.target.value } : {}); }}>
            <option value="">All users</option>{users.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
          </select></div>
      </VideoFilters>
      {list.err && <LoadError message={list.err} onRetry={list.load} />}
      {list.data ? <VideoTable data={list.data} picked={list.picked} setPicked={list.setPicked} showOwner actions={actions} onPage={list.setPage} /> : !list.err && <Spinner />}
      {actions.dialog}
    </section>
  );
}
