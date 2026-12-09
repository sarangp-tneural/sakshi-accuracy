import type { Video } from "../../api";
import { streamUrl } from "../../api";
import { fmtTime } from "../../lib/format";
import { Button } from "../ui/bits";
import { Link } from "react-router-dom";
import VideoUnavailable from "../VideoUnavailable";

interface Props {
  video: Video;
  playable: boolean;
  register: (el: HTMLVideoElement | null) => void;
  nudge: number; // seconds this tile was moved by hand
  audio: boolean;
  big: boolean;
  onNudge: (delta: number) => void;
  onAudio?: () => void; // omitted on the counting page: only the active video has sound
  onFocus: () => void;
  focusTitle?: string;
  noCount?: boolean; // hide the link that opens this video alone
  chip?: string; // small text next to the name, e.g. this camera's marks
  onRemove: () => void;
  onTogglePlay: () => void;
  timeOf: () => number; // the video time this tile shows now (for "Open to count")
}

/** One video of the side-by-side view. */
export default function CompareTile({ video: v, playable, register, nudge, audio, big, onNudge, onAudio, onFocus, focusTitle, noCount, chip, onRemove, onTogglePlay, timeOf }: Props) {
  const label = v.camera_name ?? v.name;
  return (
    <figure className={`cmp-tile ${big ? "big" : ""}`} aria-label={`Video ${v.name}`}>
      <figcaption className="cmp-head">
        <strong className="cmp-name" title={v.name}>{label}</strong>
        {v.group_area && <span className="badge unknown" title="Area">{v.group_area}</span>}
        {chip && <span className="badge unknown num" title="Marks on this camera">{chip}</span>}
        {playable && v.duration_s ? <span className="small muted num">{fmtTime(v.duration_s)}</span> : null}
        <span className="spacer" />
        {playable && (
          <span className="cmp-nudge" role="group" aria-label={`Line up ${label}`}>
            <Button size="sm" variant="ghost" title="Show this camera 1 s earlier" onClick={() => onNudge(-1)}>−1</Button>
            <Button size="sm" variant="ghost" title="Show this camera 0.1 s earlier" onClick={() => onNudge(-0.1)}>◀</Button>
            <span className="small num muted" title="How far this tile was moved by hand">{nudge === 0 ? "0.0" : (nudge > 0 ? "+" : "") + nudge.toFixed(1)}s</span>
            <Button size="sm" variant="ghost" title="Show this camera 0.1 s later" onClick={() => onNudge(0.1)}>▶</Button>
            <Button size="sm" variant="ghost" title="Show this camera 1 s later" onClick={() => onNudge(1)}>+1</Button>
          </span>
        )}
        {playable && onAudio && <Button size="sm" variant="ghost" aria-pressed={audio} title="Hear this camera" onClick={onAudio}>{audio ? "🔊" : "🔇"}</Button>}
        {playable && <Button size="sm" variant="ghost" aria-pressed={big} title={focusTitle ?? (big ? "Back to the grid" : "Make this one big")} onClick={onFocus}>⤢</Button>}
        {playable && !noCount && <Link className="btn sm ghost" to={`/videos/${v.id}?t=${timeOf().toFixed(1)}`} title="Open this video alone, to count, at this moment">Count</Link>}
        <Button size="sm" variant="ghost" aria-label={`Remove ${label} from this view`} title="Take it out of this view" onClick={onRemove}>×</Button>
      </figcaption>
      {playable
        ? <video ref={register} src={streamUrl(v.id)} preload="auto" playsInline muted onClick={onTogglePlay} />
        : <div className="cmp-na"><VideoUnavailable removedAt={v.video_removed_at} compact /><p className="small muted">{v.video_removed_at ? "The file was deleted." : `Not ready yet (${v.status}).`}</p></div>}
    </figure>
  );
}
