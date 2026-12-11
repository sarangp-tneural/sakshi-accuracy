const STATUSES = ["ready", "recording", "connecting", "processing", "partial", "failed"];

export default function VideoFilters({ search, setSearch, status, setStatus, children }:
  { search: string; setSearch: (s: string) => void; status: string; setStatus: (s: string) => void; children?: React.ReactNode }) {
  return (
    <div className="vtoolbar">
      <div className="field search"><label htmlFor="av-search">Search</label><input id="av-search" type="search" placeholder="Search videos by name" value={search} maxLength={100} autoComplete="off" onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="field"><label htmlFor="av-status">Status</label>
        <select id="av-status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
      {children}
    </div>
  );
}
