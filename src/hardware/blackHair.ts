// Hard-coded "black hair" check: no AI model, just counts very dark, colourless pixels in a frame.
// It fires on anything black and large enough (hair, a black shirt, shadows), so treat it as a hint.

export const DARK_MAX = 60        // a pixel counts as black when its brightest channel is below this (0-255)
export const GREY_SPREAD = 30     // ... and its channels are within this of each other (not a dark colour)
export const MIN_FRACTION = 0.03  // green light when at least 3% of the frame is black ...
export const MAX_FRACTION = 0.10  // ... but not more than 10% (a mostly dark frame is not a head of hair)

let canvas: HTMLCanvasElement | null = null

/** Fraction (0..1) of the frame that looks black. Downsampled to 160 px wide for speed. */
export function blackFraction(frame: ImageBitmap): number {
  const w = 160, h = Math.max(1, Math.round(frame.height * (160 / frame.width)))
  canvas ??= document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(frame, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  let dark = 0
  for (let i = 0; i < px.length; i += 4) {
    const max = Math.max(px[i], px[i + 1], px[i + 2]), min = Math.min(px[i], px[i + 1], px[i + 2])
    if (max < DARK_MAX && max - min < GREY_SPREAD) dark++
  }
  return dark / (w * h)
}
