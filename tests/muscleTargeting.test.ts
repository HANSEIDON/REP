import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getExercise, parseExercises, substitutesFor } from '../src/data/exerciseRepo'
import {
  detectAvailableGrips,
  gripLinkedExerciseId,
  matchesSubMuscleFilter,
  resolveSubMuscles,
} from '../src/data/muscleTargeting'

const raw = readFileSync(resolve(__dirname, '../public/exercises/exercises.json'), 'utf-8')
const list = parseExercises(raw)

describe('muscleTargeting & grip variants', () => {
  it('classifies back exercises into upper_back, lats, and lower_back', () => {
    const tbar = getExercise(list, 'chest-supported-t-bar-row')!
    const pulldown = getExercise(list, 'lat-pulldown')!
    const backExt = getExercise(list, 'back-extensions')!

    expect(resolveSubMuscles(tbar).primary).toContain('upper_back')
    expect(resolveSubMuscles(pulldown).primary).toContain('lats')
    expect(resolveSubMuscles(backExt).primary).toContain('lower_back')

    expect(matchesSubMuscleFilter(tbar, 'upper_back')).toBe(true)
    expect(matchesSubMuscleFilter(pulldown, 'lats')).toBe(true)
    expect(matchesSubMuscleFilter(backExt, 'lower_back')).toBe(true)
  })

  it('switches sub-muscles and linked images when grip changes', () => {
    const seatedRow = getExercise(list, 'seated-cable-row')!
    expect(detectAvailableGrips(seatedRow)?.grips).toContain('wide')

    const wideTarget = resolveSubMuscles(seatedRow, 'wide')
    const neutralTarget = resolveSubMuscles(seatedRow, 'neutral')
    expect(wideTarget.primary).toEqual(['upper_back'])
    expect(neutralTarget.primary).toEqual(['lats'])

    const latPulldown = getExercise(list, 'lat-pulldown')!
    expect(gripLinkedExerciseId(latPulldown, 'close')).toBe('close-grip-lat-pulldown')
    expect(gripLinkedExerciseId(latPulldown, 'underhand')).toBe('reverse-grip-lat-pulldown')
  })

  it('recommends grip-aware substitutes matching the active sub-target', () => {
    const seatedRow = getExercise(list, 'seated-cable-row')!
    const wideAlts = substitutesFor(list, seatedRow, 4, 'wide')
    const wideTopSub = resolveSubMuscles(wideAlts[0]).primary[0]
    expect(wideTopSub).toBe('upper_back')

    const inclinePress = getExercise(list, 'incline-bench-press')!
    expect(resolveSubMuscles(inclinePress).primary).toContain('chest_upper')
  })
})
