import { type Click, zoomAt } from 'executable-stories-core/recording/zoom';

/** The lens, as a share of the picture's width and height. */
const LENS = 0.34;

/**
 * The magnifier at `ms`: a lens over the point the camera would zoom to, showing the picture
 * `scale` times larger while the rest dims. It follows `zoomAt`'s timing, so it lifts before a
 * click, holds while a field is typed into, and settles back. The lens stays inside the picture;
 * `focus` is the point it magnifies, which can sit off the lens centre near an edge.
 */
export function magnifyAt(
  clicks: Array<Click>,
  ms: number,
  size: { width: number; height: number },
  peak = 1.6,
) {
  const camera = zoomAt(clicks, ms, peak);
  const strength = peak > 1 ? (camera.scale - 1) / (peak - 1) : 0;
  const width = size.width * LENS;
  const height = size.height * LENS;
  const clamp = (v: number, max: number) => Math.min(Math.max(0, v), max);

  return {
    strength,
    scale: camera.scale,
    x: clamp(camera.x - width / 2, size.width - width),
    y: clamp(camera.y - height / 2, size.height - height),
    width,
    height,
    focus: { x: camera.x, y: camera.y },
  };
}
