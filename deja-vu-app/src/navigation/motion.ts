import { Easing } from "react-native";

// Close to UIKit navigation: a quick start that settles gently.
export const enterEasing = Easing.bezier(0.2, 0.9, 0.3, 1);
export const exitEasing = Easing.bezier(0.3, 0, 0.2, 1);
export const pushDuration = 340;
export const popDuration = 280;
export const swapDuration = 300;

/** A later page enters from the right, an earlier one from the left. */
export function swapDirection(
  order: readonly string[],
  from: string,
  to: string,
): 1 | -1 {
  return order.indexOf(to) < order.indexOf(from) ? -1 : 1;
}

/** Leave taps and vertical scrolling to the screen. */
export function canStartBackSwipe(startX: number, dx: number, dy: number) {
  return startX <= 16 && dx > 8 && dx > Math.abs(dy) * 1.5;
}

// PanResponder resets dx when it claims the gesture. The screen coordinate
// still includes the movement before the grant, even for a single flick.
export function swipeDistance(startX: number, gesture: { moveX: number }) {
  return gesture.moveX - startX;
}

/** How far a pushed screen is still shown while a finger drags it right. */
export function dragProgress(dx: number, width: number) {
  if (width <= 0) return 1;
  return 1 - Math.min(Math.max(dx / width, 0), 1);
}

/** A drag past a third of the screen, or a quick flick right, goes back. */
export function dragGoesBack(dx: number, vx: number, width: number) {
  // A quick move back to the left cancels, as in UIKit.
  if (dx <= 0 || vx < -0.5) return false;
  return dx > width * 0.35 || vx > 0.5;
}

/**
 * Where a scrolled page lands when its pinned header switches tabs. The
 * header stays settled, so the new tab starts at its top right below it.
 */
export function pinnedOffset(offset: number, settled: number) {
  return Math.min(offset, settled);
}
