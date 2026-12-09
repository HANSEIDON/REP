import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseExercises } from '../src/data/exerciseRepo'
import { calcBmi, generateRoutines, recommendedRestSeconds, recommendedTarget, summarizeWeeklyVolume } from '../src/data/routinePlanner'
import type { UserProfile } from '../src/data/db'

const raw = readFileSync('public/exercises/exercises.json', 'utf8')
const list = parseExercises(JSON.parse(raw))

describe('routinePlanner', () => {
  it('calculates BMI categories accurately (Asian-Pacific thresholds)', () => {
    expect(calcBmi(175, 52).category).toBe('underweight')
    expect(calcBmi(175, 68).category).toBe('normal')
    expect(calcBmi(175, 73).category).toBe('overweight')
    expect(calcBmi(175, 85).category).toBe('obese')
  })

  it.each([2, 3, 4, 5, 6] as const)('generates %i unique day routines without duplicate exercises per day', (days) => {
    const profile: UserProfile = {
      heightCm: 175,
      weightKg: 75,
      goal: 'hypertrophy',
      daysPerWeek: days,
      level: 'intermediate',
      environment: 'gym',
    }
    const plans = generateRoutines(list, profile)
    expect(plans).toHaveLength(days)
    for (const p of plans) {
      expect(p.exerciseIds.length).toBeGreaterThanOrEqual(4)
      expect(new Set(p.exerciseIds).size).toBe(p.exerciseIds.length)
    }
  })

  it('respects bodyweight-only environment', () => {
    const profile: UserProfile = {
      heightCm: 170,
      weightKg: 65,
      goal: 'fat_loss',
      daysPerWeek: 3,
      level: 'beginner',
      environment: 'bodyweight',
    }
    const plans = generateRoutines(list, profile)
    for (const p of plans) {
      for (const id of p.exerciseIds) {
        const ex = list.find((e) => e.id === id)!
        expect(ex.equipment).toEqual([])
        expect(p.targets[id].weightKg).toBe(0)
      }
      // fat_loss enables supersets
      expect(Object.keys(p.supersetGroups).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('scales recommended rest and weight by goal and level', () => {
    const bench = list.find((e) => e.id === 'bench-press')!
    expect(recommendedRestSeconds(bench, 'strength')).toBeGreaterThan(recommendedRestSeconds(bench, 'fat_loss'))
    const beg = recommendedTarget(bench, {
      heightCm: 175,
      weightKg: 70,
      goal: 'hypertrophy',
      daysPerWeek: 3,
      level: 'beginner',
      environment: 'gym',
    })
    const adv = recommendedTarget(bench, {
      heightCm: 175,
      weightKg: 70,
      goal: 'strength',
      daysPerWeek: 4,
      level: 'advanced',
      environment: 'gym',
    })
    expect(adv.weightKg).toBeGreaterThan(beg.weightKg)
    expect(adv.reps).toBeLessThan(beg.reps)
    expect(adv.rir).toBeTruthy()
  })

  it('summarizes weekly effective volume per muscle group', () => {
    const plans = generateRoutines(list, {
      heightCm: 175,
      weightKg: 75,
      goal: 'hypertrophy',
      daysPerWeek: 4,
      level: 'intermediate',
      environment: 'gym',
    })
    const vol = summarizeWeeklyVolume(plans, list)
    expect(vol.length).toBeGreaterThan(0)
    expect(vol[0].sets).toBeGreaterThanOrEqual(6)
  })
})
