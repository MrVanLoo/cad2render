// The small timeline and names along the bottom of a moving video, drawn over the finished frame.
import type { Story } from './story';

export interface TimelineSpot {
  readonly label: string;
  /** Pixels. */
  readonly x: number;
  readonly width: number;
  /** 0 to 1: how much of the bar is filled. */
  readonly done: number;
  readonly now: boolean;
  /** False when the name doesn't fit and it isn't this mechanism's turn. */
  readonly named: boolean;
}

/** Room for it, as a part of the frame's height. */
export const TIMELINE_BAND = 0.1;
const SMALLEST_TEXT = 12;

/** `measure`: a label's width in pixels. */
export function timelineSpots(story: Story, t: number, left: number, width: number, measure: (text: string) => number): TimelineSpot[] {
  const at = (s: number): number => left + (width * s) / story.seconds;
  // One name too long for its bar: show only the name of what is moving, so none run together.
  const allFit = story.shots.every((s, i) => measure(s.mechanism.label) + 8 <= at(story.shots[i + 1]?.start ?? story.seconds) - at(s.start));
  return story.shots.map((s, i) => {
    const next = story.shots[i + 1];
    const now = t >= s.start && t < (next ? next.start : Infinity);
    return {
      label: s.mechanism.label,
      x: at(s.start),
      width: at(s.end) - at(s.start),
      done: Math.min(1, Math.max(0, (t - s.start) / (s.end - s.start))),
      now,
      named: allFit || now,
    };
  });
}

export function drawTimeline(ctx: CanvasRenderingContext2D, story: Story, t: number, dark: boolean, panel: boolean): void {
  const { width, height } = ctx.canvas;
  if (story.shots.length === 0) return;
  const k = Math.min(width, height * 1.6) / 1280;
  const pad = 56 * k;
  // In a small GIF the names would be too small to read, so they stop shrinking.
  const text = Math.max(SMALLEST_TEXT, 16 * k);
  const y = height - 29 * k - 1.31 * text;
  const [ink, bar] = dark ? ['#ffffff', '#b9a3e8'] : ['#26222e', '#614994'];
  ctx.save();
  if (panel) {
    ctx.fillStyle = dark ? 'rgba(20,20,24,.6)' : 'rgba(255,255,255,.72)';
    ctx.fillRect(0, height * (1 - TIMELINE_BAND), width, height * TIMELINE_BAND);
  }
  ctx.font = `600 ${text}px Prompt, sans-serif`;
  const spots = timelineSpots(story, t, pad, width - 2 * pad, (s) => ctx.measureText(s).width);
  for (const s of spots) {
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(s.x, y, s.width, 6 * k);
    ctx.globalAlpha = 1;
    ctx.fillStyle = bar;
    ctx.fillRect(s.x, y, s.width * s.done, 6 * k);
    if (!s.named) continue;
    ctx.font = s.now ? `600 ${text}px Prompt, sans-serif` : `400 ${text}px Lexend, sans-serif`;
    ctx.fillStyle = ink;
    const over = s.x + ctx.measureText(s.label).width - (width - pad / 2);
    ctx.fillText(s.label, s.x - Math.max(0, over), y + 6 * k + 1.31 * text);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
