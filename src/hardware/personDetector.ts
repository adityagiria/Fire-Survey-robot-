// In-browser person detection (TensorFlow.js COCO-SSD) for the IP Webcam feed.
// The libraries and model are loaded only when detection is switched on, so they do not slow the
// dashboard down otherwise. The model weights are downloaded once from Google's model storage.
import type { ObjectDetection } from '@tensorflow-models/coco-ssd'

/** A detected person; x, y, w, h are fractions (0..1) of the frame. */
export type PersonBox = { x: number; y: number; w: number; h: number; score: number }

export const MIN_PERSON_SCORE = 0.5

let model: Promise<ObjectDetection> | null = null
let canvas: HTMLCanvasElement | null = null

export function loadPersonDetector(): Promise<ObjectDetection> {
  if (!model) {
    model = (async () => {
      const tf = await import('@tensorflow/tfjs')
      await tf.ready()
      const cocoSsd = await import('@tensorflow-models/coco-ssd')
      return cocoSsd.load({ base: 'lite_mobilenet_v2' })
    })()
    model.catch(() => { model = null })  // allow a retry after a failed download
  }
  return model
}

export async function detectPeople(frame: ImageBitmap): Promise<PersonBox[]> {
  const detector = await loadPersonDetector()
  canvas ??= document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  canvas.getContext('2d')?.drawImage(frame, 0, 0)
  const found = await detector.detect(canvas, 10, MIN_PERSON_SCORE)
  return found
    .filter(item => item.class === 'person' && item.score >= MIN_PERSON_SCORE)
    .map(item => {
      const [x, y, w, h] = item.bbox
      return { x: x / frame.width, y: y / frame.height, w: w / frame.width, h: h / frame.height, score: item.score }
    })
}
