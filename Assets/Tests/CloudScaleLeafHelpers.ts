/**
 * Shared helpers for the LEAF scenarios covering the Cloud Scale done criteria 1–5 (devpost/design-brief.md).
 *
 * Marks go through CloudScaleController.markAtWorldPoint() — the same path a real pinch
 * on a cloud takes — using the exact key points from getState().cloudKeyPointsWorld,
 * so the numbers do not depend on where a simulated hand happens to hit the collider.
 * Scenarios share Lens state, so each one starts from reset() (no marks, sample air,
 * fair-weather type) and checks journal changes as deltas.
 */
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {CloudScaleController} from "../Scripts/CloudScaleController"

export const TOL = 0.02 // ±2 % from the brief

export function controller(): CloudScaleController {
  const so = findSceneObjectByName("CloudScaleController")
  if (!so) throw new Error("CloudScaleController scene object not found")
  const c = so.getComponent(CloudScaleController.getTypeName()) as CloudScaleController
  if (!c) throw new Error("CloudScaleController component not found")
  return c
}

export function near(label: string, actual: number | undefined, expected: number): void {
  const a = actual === undefined ? NaN : actual
  const rel = Math.abs(a - expected) / Math.abs(expected)
  print("[CloudScaleLeaf] " + label + " = " + a + " (expected " + expected + " ±2%, off " + (rel * 100).toFixed(2) + "%)")
  expect(rel <= TOL).toBe(true)
}

export function has(label: string, text: string, part: string): void {
  const ok = text.indexOf(part) >= 0
  print("[CloudScaleLeaf] " + label + " contains '" + part + "': " + ok + "  | " + text.replace(/\n/g, " / "))
  expect(ok).toBe(true)
}

export async function reset(c: CloudScaleController): Promise<void> {
  let guard = 8
  while (c.getState().marksDone > 0 && guard-- > 0) c.undoLastMark()
  c.setAir(31)
  c.setDewPoint(21)
  c.setCloudType("fair")
  await sleep(300)
  expect(c.getState().marksDone).toBe(0)
}

export async function markAll(c: CloudScaleController, id: string, count: number): Promise<void> {
  const kp = c.getState().cloudKeyPointsWorld[id]
  if (!kp) throw new Error("No key points for cloud " + id)
  const pts = [kp.base, kp.left, kp.right, kp.top]
  for (let i = 0; i < count; i++) {
    c.markAtWorldPoint(pts[i])
    await sleep(250)
  }
}

