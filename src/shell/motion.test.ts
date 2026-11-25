import { describe, expect, it } from 'vitest'
import { fallPath, keyframes, launchPath, poses, settleTime, slidePath, spring } from './motion'

const parse = (translate: unknown) => String(translate).split(' ').map(parseFloat)
const last = <T>(list: T[]) => list[list.length - 1]

describe('screen motion curves', () => {
  it('springs settle on their target', () => {
    const s = { omega: 16, zeta: 0.72 }
    const p = spring(s)
    expect(p(0)).toBe(0)
    expect(Math.abs(p(settleTime(s)) - 1)).toBeLessThan(0.003)
  })

  it('arrivals start a full distance back and end exactly at rest', () => {
    const path = slidePath({ omega: 16, zeta: 0.72 }, [-1, 0], 1100, true)
    const frames = keyframes(poses(path), { toRest: true })
    expect(parse(frames[0].translate)).toEqual([1100, 0])
    expect(last(frames)!.translate).toBe('0px 0px')
    expect(last(frames)!.offset).toBe(1)
  })

  it('leans into sideways motion, then sways back upright', () => {
    const path = slidePath({ omega: 44, zeta: 0.72 }, [1, 0], 1100, false, { lean: 2e-4 })
    const list = poses(path)
    const rot = list.map((p) => p.rot)
    // Moving right tilts clockwise (top leads), then it swings past upright and settles.
    expect(Math.max(...rot)).toBeGreaterThan(2)
    expect(Math.min(...rot)).toBeLessThan(0)
    expect(Math.abs(last(rot)!)).toBeLessThan(0.2)
  })

  it('turns a group about its centre as one rigid body', () => {
    // A member 10 units right of the group centre, group turned 90° clockwise: it ends up 10 below.
    const frames = keyframes([{ x: 0, y: 0, rot: 90 }], { pivot: [10, 0], rotate: true })
    const [dx, dy] = parse(frames[0].translate)
    expect(dx).toBeCloseTo(-10)
    expect(dy).toBeCloseTo(10)
  })

  it('launches clear the screen after a crouch the other way', () => {
    const path = launchPath([0, -1], 2300)
    const ys = poses(path).map((p) => p.y)
    expect(Math.max(...ys)).toBeGreaterThan(20) // dipped down first
    expect(last(ys)).toBeCloseTo(-2300)
  })

  it('never stretches: keyframes only move and turn', () => {
    const path = slidePath({ omega: 22, zeta: 0.68 }, [0, 1], 2300, true, { lean: 3.4e-4 })
    const frames = keyframes(poses(path), { toRest: true, rotate: true })
    expect(frames.every((f) => f.scale === undefined && f.transform === undefined)).toBe(true)
  })

  it('falls reach their distance when the path ends', () => {
    const path = fallPath(2000, 100, 90)
    const [, y] = path.at(path.duration)
    expect(y).toBeCloseTo(2000)
  })
})
