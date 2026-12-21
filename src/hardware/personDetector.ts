// In-browser person detection with a pre-trained YOLOv8n model (Ultralytics, COCO classes, AGPL-3.0),
// exported to ONNX and served from /models/yolov8n.onnx. Runs with ONNX Runtime Web (WebAssembly).
// The runtime and model load only when detection is switched on.
import type { InferenceSession } from 'onnxruntime-web'

/** A detected person; x, y, w, h are fractions (0..1) of the frame. */
export type PersonBox = { x: number; y: number; w: number; h: number; score: number }

export const MIN_PERSON_SCORE = 0.4
const INPUT = 640              // YOLOv8 input size
const PERSON_CLASS = 0         // COCO class 0 = person
const IOU_LIMIT = 0.45
const ORT_VERSION = '1.31.1'

let session: Promise<{ ort: typeof import('onnxruntime-web'); s: InferenceSession }> | null = null
let canvas: HTMLCanvasElement | null = null

export function loadPersonDetector() {
  if (!session) {
    session = (async () => {
      const ort = await import('onnxruntime-web')
      ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`
      const s = await ort.InferenceSession.create('/models/yolov8n.onnx', { executionProviders: ['wasm'] })
      return { ort, s }
    })()
    session.catch(() => { session = null })  // allow a retry after a failed load
  }
  return session
}

const iou = (a: PersonBox, b: PersonBox) => {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  return inter / (a.w * a.h + b.w * b.h - inter || 1)
}

export async function detectPeople(frame: ImageBitmap): Promise<PersonBox[]> {
  const { ort, s } = await loadPersonDetector()
  // Letterbox the frame into 640x640, keeping its aspect ratio.
  const scale = Math.min(INPUT / frame.width, INPUT / frame.height)
  const dw = frame.width * scale, dh = frame.height * scale
  const ox = (INPUT - dw) / 2, oy = (INPUT - dh) / 2
  canvas ??= document.createElement('canvas')
  canvas.width = INPUT
  canvas.height = INPUT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, INPUT, INPUT)
  ctx.drawImage(frame, ox, oy, dw, dh)
  const pixels = ctx.getImageData(0, 0, INPUT, INPUT).data
  const plane = INPUT * INPUT
  const input = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    input[i] = pixels[i * 4] / 255
    input[plane + i] = pixels[i * 4 + 1] / 255
    input[2 * plane + i] = pixels[i * 4 + 2] / 255
  }
  const feeds = { [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, INPUT, INPUT]) }
  const output = (await s.run(feeds))[s.outputNames[0]]
  // Output [1, 84, N]: rows 0-3 = cx, cy, w, h (input pixels); rows 4.. = class scores.
  const data = output.data as Float32Array
  const n = output.dims[2]
  const found: PersonBox[] = []
  for (let i = 0; i < n; i++) {
    const score = data[(4 + PERSON_CLASS) * n + i]
    if (score < MIN_PERSON_SCORE) continue
    // Some exports (e.g. EdgeFirst) give boxes as 0..1 fractions of the input, others in input pixels.
    const unit = data[2 * n + i] <= 1.5 && data[3 * n + i] <= 1.5 && data[i] <= 1.5 && data[n + i] <= 1.5 ? INPUT : 1
    const cx = data[i] * unit, cy = data[n + i] * unit, w = data[2 * n + i] * unit, h = data[3 * n + i] * unit
    found.push({
      x: (cx - w / 2 - ox) / dw, y: (cy - h / 2 - oy) / dh, w: w / dw, h: h / dh, score,
    })
  }
  // Non-maximum suppression.
  found.sort((a, b) => b.score - a.score)
  const kept: PersonBox[] = []
  for (const box of found) if (kept.every(k => iou(k, box) < IOU_LIMIT)) kept.push(box)
  return kept.map(b => ({ ...b, x: Math.max(0, b.x), y: Math.max(0, b.y), w: Math.min(b.w, 1 - Math.max(0, b.x)), h: Math.min(b.h, 1 - Math.max(0, b.y)) }))
}
