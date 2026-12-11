import { useCallback, useEffect, useState } from "react";
import type { AdminVideoFilter, AdminVideos } from "../../api";

/** The filter, paging, search debounce and selection of a list of videos; `fetcher` loads one page. */
export function useVideoList(fetcher: (f: AdminVideoFilter) => Promise<AdminVideos>, extra: Partial<AdminVideoFilter> = {}) {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminVideos | null>(null);
  const [err, setErr] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const userId = extra.user_id ?? null;

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const load = useCallback(() => {
    fetcher({ q, status, user_id: userId, page }).then((d) => { setData(d); setErr(""); }).catch((e) => setErr(e.message));
    setPicked(new Set());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, userId, page, fetcher]);
  useEffect(() => { load(); }, [load]);
  return { data, err, load, picked, setPicked, page, setPage, status, setStatus: (s: string) => { setStatus(s); setPage(1); }, search, setSearch };
}
