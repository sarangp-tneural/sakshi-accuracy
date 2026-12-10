import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { DashGroup, DashVideo, Finding, RolledMetrics } from "../../api";
import { SEVERITY, countOffPct, matchVideo, sortVideos, type SortDir, type SortKey } from "../../lib/dashboard";
import { fmtPct } from "../../lib/evaluation";
import { fmtDateTime } from "../../lib/format";

const n = (v: number | null | undefined) => (v === null || v === undefined ? "—" : String(v));

export function Card({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="dcard">
      <span className="dlabel">{label}</span>
      <b className={`dvalue num ${tone ?? ""}`}>{value}</b>
      {sub && <span className="dsub small muted">{sub}</span>}
    </div>
  );
}

const tone = (v: number | null, warn = 80, bad = 60): "good" | "warn" | "bad" | undefined => (v === null ? undefined : v < bad ? "bad" : v < warn ? "warn" : "good");

export function SummaryCards({ cards }: { cards: { added: number; marked: number; sakshi: number; tp: number; metrics: RolledMetrics; count_off_pct: number | null; actual_total: number; system_total: number } }) {
  const m = cards.metrics;
  const off = cards.count_off_pct;
  return (
    <div className="dcards" role="group" aria-label="Summary">
      <Card label="Videos" value={String(cards.added)} sub={`${cards.sakshi} with a Sakshi result · ${cards.tp} with TP`} />
      <Card label="Actual vs system" value={`${cards.actual_total} / ${cards.system_total}`} sub="your count / Sakshi's count"
        tone={off === null ? undefined : Math.abs(off) >= 50 ? "bad" : Math.abs(off) >= 20 ? "warn" : "good"} />
      <Card label="Count off" value={off === null ? "—" : `${off > 0 ? "+" : ""}${off}%`} sub={off === null ? "needs Sakshi counts" : off > 0 ? "Sakshi over-counts overall" : off < 0 ? "Sakshi under-counts overall" : "matches"} />
      <Card label="Precision" value={fmtPct(m.precision)} sub={m.videos ? `over ${m.videos} video${m.videos === 1 ? "" : "s"} with TP` : "needs TP"} tone={tone(m.precision)} />
      <Card label="Recall" value={fmtPct(m.recall)} sub={m.videos ? `FP ${n(m.fp)} · FN ${n(m.fn)}` : "needs TP"} tone={tone(m.recall)} />
      <Card label="Gender accuracy" value={fmtPct(m.gender_accuracy)} sub={`coverage ${fmtPct(m.gender_coverage)}`} tone={tone(m.gender_accuracy)} />
    </div>
  );
}

export function Findings({ items }: { items: Finding[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 8);
  if (!items.length) return <p className="muted small">Nothing to flag.</p>;
  return (
    <>
      <ul className="findings">
        {shown.map((f, i) => {
          const s = SEVERITY[f.severity];
          return (
            <li key={i} className={`finding ${s.cls}`}>
              <span className="fi" aria-hidden>{s.icon}</span><span className="sr-only">{s.label}: </span>
              <span className="ft">{f.text}</span>
              {f.link !== "/dashboard" && <Link className="small" to={f.link}>Open</Link>}
            </li>
          );
        })}
      </ul>
      {items.length > 8 && <button className="btn sm" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </>
  );
}

export function GroupTable({ groups, by }: { groups: DashGroup[]; by: "project" | "camera" }) {
  if (!groups.length) return <p className="muted small">No videos in this selection.</p>;
  return (
    <div className="scroll-x">
      <table className="table cmp">
        <thead><tr>
          <th scope="col">{by === "camera" ? "Camera" : "Project"}</th><th scope="col">Videos</th><th scope="col">With TP</th><th scope="col">Actual</th><th scope="col">System</th>
          <th scope="col">TP</th><th scope="col">FP</th><th scope="col">FN</th><th scope="col">Precision</th><th scope="col">Recall</th><th scope="col">Gender acc.</th>
        </tr></thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.id + g.label}>
              <th scope="row">{g.label}</th><td className="num">{g.videos}</td><td className="num">{g.with_tp}</td>
              <td className="num">{n(g.metrics.actual)}</td><td className="num">{n(g.metrics.system)}</td><td className="num">{n(g.metrics.tp)}</td>
              <td className="num">{n(g.metrics.fp)}</td><td className="num">{n(g.metrics.fn)}</td>
              <td className="num">{fmtPct(g.metrics.precision)}</td><td className="num">{fmtPct(g.metrics.recall)}</td><td className="num">{fmtPct(g.metrics.gender_accuracy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const COLS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Video" }, { key: "created", label: "Added" }, { key: "actual", label: "Actual" }, { key: "system", label: "System" },
  { key: "off", label: "Off" }, { key: "tp", label: "TP" }, { key: "precision", label: "Precision" }, { key: "recall", label: "Recall" },
];
const PAGE = 25;

export function VideoTable({ videos, truncated }: { videos: DashVideo[]; truncated: boolean }) {
  const [q, setQ] = useState("");
  const [key, setKey] = useState<SortKey>("created");
  const [dir, setDir] = useState<SortDir>("desc");
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => sortVideos(videos.filter((v) => matchVideo(v, q)), key, dir), [videos, q, key, dir]);
  const click = (k: SortKey) => { if (k === key) setDir((d) => (d === "asc" ? "desc" : "asc")); else { setKey(k); setDir(k === "name" ? "asc" : "desc"); } };
  return (
    <>
      <input className="dsearch" type="search" placeholder="Search video, project or camera" aria-label="Search videos" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
      <div className="scroll-x">
        <table className="table cmp">
          <thead><tr>
            {COLS.map((c) => (
              <th key={c.key} scope="col" aria-sort={c.key === key ? (dir === "asc" ? "ascending" : "descending") : "none"}>
                <button className="thbtn" onClick={() => click(c.key)}>{c.label}{c.key === key ? (dir === "asc" ? " ▲" : " ▼") : ""}</button>
              </th>
            ))}
            <th scope="col">Where</th>
          </tr></thead>
          <tbody>
            {rows.slice(0, limit).map((v) => {
              const off = countOffPct(v.actual, v.system);
              return (
                <tr key={v.id} className={v.problems.length ? "row-bad" : ""}>
                  <th scope="row"><Link to={`/videos/${v.id}`} title={v.name}>{v.name}</Link>{v.problems.length > 0 && <span className="badge bad" title={v.problems[0]}>check numbers</span>}</th>
                  <td className="small muted nowrap">{fmtDateTime(v.created_at).split(",").slice(0, 2).join(",")}</td>
                  <td className="num">{v.actual}</td><td className="num">{n(v.system)}</td>
                  <td className="num">{off === null ? "—" : `${off > 0 ? "+" : ""}${off}%`}</td>
                  <td className="num">{n(v.tp)}</td><td className="num">{fmtPct(v.metrics.precision)}</td><td className="num">{fmtPct(v.metrics.recall)}</td>
                  <td className="small muted">{v.project}{v.camera ? ` · ${v.camera}` : ""}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={9} className="muted">{videos.length ? "No video matches the search." : "No videos in this selection."}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="row">
        {rows.length > limit && <button className="btn sm" onClick={() => setLimit((l) => l + PAGE)}>Show {Math.min(PAGE, rows.length - limit)} more</button>}
        <span className="small muted">{Math.min(limit, rows.length)} of {rows.length}{truncated ? " (the list is limited to the newest 500 videos)" : ""}</span>
      </div>
    </>
  );
}
