import type { Exercise } from './exerciseRepo'
import type { ExperienceLevel, FitnessGoal, GymEnvironment, UserProfile } from './db'

export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese'

export interface BmiInfo {
  bmi: number
  category: BmiCategory
  label: string
  advice: string
}

export interface ExerciseTarget {
  sets: number
  reps: number
  weightKg: number
  restSeconds: number
  rir: string
}

export interface PlannedRoutine {
  name: string
  focus: string
  exerciseIds: string[]
  supersetGroups: Record<string, string>
  targets: Record<string, ExerciseTarget>
}

export const GOAL_OPTIONS: { value: FitnessGoal; label: string; desc: string }[] = [
  { value: 'hypertrophy', label: '근비대', desc: '근육량 증가 · 8~12회' },
  { value: 'strength', label: '근력', desc: '고중량 · 5~6회' },
  { value: 'fat_loss', label: '체지방 감량', desc: '고반복 · 짧은 휴식 · 슈퍼세트' },
  { value: 'beginner', label: '기초 체력', desc: '입문 적응 · 10회 안정적' },
]

export const LEVEL_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: 'beginner', label: '입문 (6개월 미만)' },
  { value: 'intermediate', label: '중급 (6개월~2년)' },
  { value: 'advanced', label: '고급 (2년 이상)' },
]

export const ENV_OPTIONS: { value: GymEnvironment; label: string }[] = [
  { value: 'gym', label: '헬스장 (머신+프리)' },
  { value: 'home', label: '홈짐 (덤벨·밴드)' },
  { value: 'bodyweight', label: '맨몸' },
]

const HOME_EQUIPS = new Set([
  'dumbbell',
  'kettlebell',
  'band',
  'mini-band',
  'pull-up-bar',
  'bench',
  'incline-bench',
  'ab-wheel',
  'stability-ball',
  'jump-rope',
])

const MACHINE_OR_CABLE = new Set(['machine', 'smith-machine', 'cable'])

/** 아시아-태평양(대한비만학회) 기준 BMI 계산 */
export function calcBmi(heightCm: number, weightKg: number): BmiInfo {
  const h = Math.max(100, Math.min(250, heightCm)) / 100
  const w = Math.max(30, Math.min(250, weightKg))
  const bmi = Math.round((w / (h * h)) * 10) / 10
  if (bmi < 18.5) {
    return {
      bmi,
      category: 'underweight',
      label: '저체중',
      advice: '복합 다관절 운동 중심에 충분한 휴식(90초+)으로 근매스 증가에 집중합니다.',
    }
  }
  if (bmi < 23) {
    return {
      bmi,
      category: 'normal',
      label: '정상',
      advice: '목표에 맞춰 복합 운동과 고립 머신을 균형 있게 배치합니다.',
    }
  }
  if (bmi < 25) {
    return {
      bmi,
      category: 'overweight',
      label: '과체중',
      advice: '대근육 복합 운동과 짧은 휴식으로 에너지 소모를 높입니다. (근육량이 많다면 목표 위주로 선택하세요)',
    }
  }
  return {
    bmi,
    category: 'obese',
    label: '비만 구간',
    advice: '관절 부담이 적은 머신·케이블 비중을 높이고 대근육 위주로 안전하게 구성합니다.',
  }
}

/** 운동 성격 및 목표에 따른 권장 휴식 시간(초) */
export function recommendedRestSeconds(ex: Exercise, goal: FitnessGoal): number {
  const isCompound = ex.category === 'compound'
  const heavyPattern = ex.movementPattern === 'squat' || ex.movementPattern === 'hinge'
  if (goal === 'strength') {
    if (heavyPattern && isCompound) return 150
    return isCompound ? 120 : 90
  }
  if (goal === 'fat_loss') {
    return isCompound ? 60 : 45
  }
  if (goal === 'beginner') {
    return isCompound ? 90 : 60
  }
  // hypertrophy
  if (heavyPattern && isCompound) return 120
  return isCompound ? 90 : 60
}

/** 처음 수행하는 운동의 체중·경력·목표 기반 권장 세트/무게/횟수 */
export function recommendedTarget(ex: Exercise, profile: UserProfile): ExerciseTarget {
  const restSeconds = recommendedRestSeconds(ex, profile.goal)
  const isCompound = ex.category === 'compound'

  let reps = 10
  let rir = 'RIR 2'
  if (profile.goal === 'strength') {
    reps = isCompound ? 5 : 8
    rir = isCompound ? 'RIR 2~3' : 'RIR 1~2'
  } else if (profile.goal === 'hypertrophy') {
    reps = isCompound ? 10 : 12
    rir = isCompound ? 'RIR 1~2' : 'RIR 0~1'
  } else if (profile.goal === 'fat_loss') {
    reps = 15
    rir = 'RIR 2'
  } else {
    reps = 10
    rir = 'RIR 2~3'
  }

  let sets = 3
  if (profile.level === 'intermediate' && isCompound && profile.goal !== 'fat_loss') {
    sets = 4
  } else if (profile.level === 'advanced' && profile.goal !== 'fat_loss') {
    sets = 4
  }

  if (ex.equipment.length === 0) {
    return { sets, reps, weightKg: 0, restSeconds, rir }
  }

  // 체중 기반 안전 시작 비율
  const mainMuscle = ex.muscles.primary[0] ?? 'chest'
  let muscleRatio = 0.35
  if (mainMuscle === 'quads' || mainMuscle === 'glutes' || mainMuscle === 'hamstrings') {
    muscleRatio = isCompound ? 0.75 : 0.4
  } else if (mainMuscle === 'chest' || mainMuscle === 'back' || mainMuscle === 'lats') {
    muscleRatio = isCompound ? 0.55 : 0.25
  } else if (mainMuscle === 'shoulders') {
    muscleRatio = isCompound ? 0.35 : 0.15
  } else if (mainMuscle === 'biceps' || mainMuscle === 'triceps') {
    muscleRatio = 0.2
  } else if (mainMuscle === 'calves') {
    muscleRatio = 0.5
  } else if (mainMuscle === 'core' || mainMuscle === 'obliques') {
    muscleRatio = 0.2
  }

  const eq = ex.equipment[0]
  let eqFactor = 0.6
  if (eq === 'barbell' || eq === 'trap-bar') eqFactor = 1.0
  else if (eq === 'machine' || eq === 'smith-machine') eqFactor = 0.9
  else if (eq === 'cable') eqFactor = 0.45
  else if (eq === 'dumbbell' || eq === 'kettlebell') eqFactor = 0.32
  else if (eq === 'ez-bar') eqFactor = 0.85
  else if (eq === 'band' || eq === 'mini-band') eqFactor = 0.2

  const levelFactor =
    profile.level === 'beginner' ? 0.65 : profile.level === 'intermediate' ? 1.0 : 1.3
  const goalFactor =
    profile.goal === 'strength' ? 1.15 : profile.goal === 'fat_loss' ? 0.85 : 1.0

  const rawKg = profile.weightKg * muscleRatio * eqFactor * levelFactor * goalFactor
  const weightKg = Math.max(2.5, Math.round(rawKg / 2.5) * 2.5)

  return { sets, reps, weightKg, restSeconds, rir }
}

/** 신장성 근비대(Stretch-Mediated Hypertrophy) 연구에서 유리한 대표 동작 */
const STRETCH_HYPERTROPHY_IDS = new Set([
  'pec-deck',
  'incline-dumbbell-fly',
  'cable-fly-low-to-high',
  'cable-fly-high-to-low',
  'romanian-deadlift',
  'seated-leg-curl',
  'incline-dumbbell-curl',
  'cable-overhead-triceps-extension',
  'overhead-triceps-extension',
  'dumbbell-pullover',
  'straight-arm-pulldown',
  'bulgarian-split-squat',
  'lat-pulldown',
])

interface SlotSpec {
  muscles: string[]
  patterns?: string[]
  category?: 'compound' | 'isolation'
}

interface DayTemplate {
  title: string
  focus: string
  slots: SlotSpec[]
  /** 짝지을 슬롯 인덱스 쌍 (예: [3, 4]) */
  supersetPair?: [number, number]
}

const TEMPLATES: Record<2 | 3 | 4 | 5 | 6, DayTemplate[]> = {
  2: [
    {
      title: 'Day 1 · 전신 A',
      focus: '하체 · 가슴 · 등 · 코어',
      slots: [
        { muscles: ['quads', 'glutes'], patterns: ['squat'], category: 'compound' },
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['back', 'lats'], patterns: ['pull-h', 'pull-v'], category: 'compound' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['core'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 2 · 전신 B',
      focus: '후면 하체 · 어깨 · 등 · 팔',
      slots: [
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['lats', 'back'], patterns: ['pull-v', 'pull-h'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['biceps', 'triceps'] },
      ],
      supersetPair: [3, 4],
    },
  ],
  3: [
    {
      title: 'Day 1 · 푸시 (가슴·어깨·삼두)',
      focus: '가슴 · 전면/측면 어깨 · 삼두',
      slots: [
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['triceps'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 2 · 풀 (등·이두·후면)',
      focus: '광배근 · 등 중앙 · 이두',
      slots: [
        { muscles: ['lats', 'back'], patterns: ['pull-v'], category: 'compound' },
        { muscles: ['back', 'lats'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['shoulders', 'back'], category: 'isolation' },
        { muscles: ['biceps'] },
        { muscles: ['core'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 3 · 하체 (하체 전체·코어)',
      focus: '대퇴사두 · 햄스트링 · 둔근 · 종아리',
      slots: [
        { muscles: ['quads', 'glutes'], patterns: ['squat'], category: 'compound' },
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads', 'glutes'], patterns: ['lunge'] },
        { muscles: ['calves'] },
        { muscles: ['core'] },
      ],
      supersetPair: [3, 4],
    },
  ],
  4: [
    {
      title: 'Day 1 · 상체 A',
      focus: '가슴 · 등 · 어깨 · 팔',
      slots: [
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['back', 'lats'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['biceps'], category: 'isolation' },
        { muscles: ['triceps'], category: 'isolation' },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 2 · 하체 A',
      focus: '대퇴사두 · 둔근 · 종아리 · 코어',
      slots: [
        { muscles: ['quads', 'glutes'], patterns: ['squat'], category: 'compound' },
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads'], category: 'isolation' },
        { muscles: ['calves'] },
        { muscles: ['core'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 3 · 상체 B',
      focus: '수직 풀 · 인클라인 가슴 · 측면 어깨',
      slots: [
        { muscles: ['lats', 'back'], patterns: ['pull-v'], category: 'compound' },
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['back', 'lats'], patterns: ['pull-h'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 4 · 하체 B',
      focus: '햄스트링 · 둔근 · 런지 · 복부',
      slots: [
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads', 'glutes'], patterns: ['lunge'] },
        { muscles: ['hamstrings'], category: 'isolation' },
        { muscles: ['glutes', 'adductors'] },
        { muscles: ['core', 'obliques'] },
      ],
      supersetPair: [2, 3],
    },
  ],
  5: [
    {
      title: 'Day 1 · 푸시',
      focus: '가슴 · 어깨 · 삼두',
      slots: [
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['triceps'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 2 · 풀',
      focus: '등 · 후면 어깨 · 이두',
      slots: [
        { muscles: ['lats', 'back'], patterns: ['pull-v'], category: 'compound' },
        { muscles: ['back'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['lats', 'back'], category: 'isolation' },
        { muscles: ['biceps'] },
        { muscles: ['core'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 3 · 하체',
      focus: '대퇴사두 · 햄스트링 · 둔근',
      slots: [
        { muscles: ['quads', 'glutes'], patterns: ['squat'], category: 'compound' },
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads'], category: 'isolation' },
        { muscles: ['hamstrings'], category: 'isolation' },
        { muscles: ['calves'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 4 · 상체 집중',
      focus: '가슴 · 등 · 팔 슈퍼세트',
      slots: [
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['back', 'lats'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['biceps'], category: 'isolation' },
        { muscles: ['triceps'], category: 'isolation' },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 5 · 하체 & 코어',
      focus: '둔근 · 런지 · 코어',
      slots: [
        { muscles: ['glutes', 'hamstrings'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads', 'glutes'], patterns: ['lunge'] },
        { muscles: ['adductors', 'glutes'] },
        { muscles: ['calves'] },
        { muscles: ['core', 'obliques'] },
      ],
      supersetPair: [3, 4],
    },
  ],
  6: [
    {
      title: 'Day 1 · 푸시 A',
      focus: '가슴 복합 · 어깨 · 삼두',
      slots: [
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['triceps'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 2 · 풀 A',
      focus: '수직/수평 등 · 이두',
      slots: [
        { muscles: ['lats', 'back'], patterns: ['pull-v'], category: 'compound' },
        { muscles: ['back'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['lats', 'back'], category: 'isolation' },
        { muscles: ['biceps'] },
        { muscles: ['core'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 3 · 하체 A',
      focus: '스쿼트 · 햄스트링 · 종아리',
      slots: [
        { muscles: ['quads', 'glutes'], patterns: ['squat'], category: 'compound' },
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads'], category: 'isolation' },
        { muscles: ['calves'] },
        { muscles: ['core'] },
      ],
      supersetPair: [3, 4],
    },
    {
      title: 'Day 4 · 푸시 B',
      focus: '상부 가슴 · 측면 어깨 · 삼두',
      slots: [
        { muscles: ['shoulders'], patterns: ['push-v'], category: 'compound' },
        { muscles: ['chest'], patterns: ['push-h'], category: 'compound' },
        { muscles: ['chest'], category: 'isolation' },
        { muscles: ['shoulders'], category: 'isolation' },
        { muscles: ['triceps'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 5 · 풀 B',
      focus: '로우 · 후면 어깨 · 이두',
      slots: [
        { muscles: ['back', 'lats'], patterns: ['pull-h'], category: 'compound' },
        { muscles: ['lats'], patterns: ['pull-v'], category: 'compound' },
        { muscles: ['shoulders', 'back'], category: 'isolation' },
        { muscles: ['biceps'] },
        { muscles: ['obliques', 'core'] },
      ],
      supersetPair: [2, 3],
    },
    {
      title: 'Day 6 · 하체 B',
      focus: '힙 힌지 · 런지 · 고립',
      slots: [
        { muscles: ['hamstrings', 'glutes'], patterns: ['hinge'], category: 'compound' },
        { muscles: ['quads', 'glutes'], patterns: ['lunge'] },
        { muscles: ['hamstrings'], category: 'isolation' },
        { muscles: ['glutes', 'adductors'] },
        { muscles: ['calves'] },
      ],
      supersetPair: [2, 3],
    },
  ],
}

function allowedByEnv(ex: Exercise, env: GymEnvironment): boolean {
  if (env === 'bodyweight') return ex.equipment.length === 0
  if (env === 'home') return ex.equipment.length === 0 || ex.equipment.every((e) => HOME_EQUIPS.has(e))
  return true
}

function pickForSlot(
  pool: Exercise[],
  slot: SlotSpec,
  usedGlobal: Set<string>,
  usedToday: Set<string>,
  preferMachine: boolean,
  preferStretch: boolean,
): Exercise | undefined {
  const candidates = pool.filter(
    (ex) =>
      !usedToday.has(ex.id) &&
      ex.category !== 'stretch' &&
      ex.category !== 'mobility' &&
      slot.muscles.some((m) => ex.muscles.primary.includes(m)),
  )
  if (candidates.length === 0) return undefined

  const scored = candidates.map((ex) => {
    let score = 0
    if (!usedGlobal.has(ex.id)) score += 60
    if (ex.muscles.primary[0] && slot.muscles[0] === ex.muscles.primary[0]) score += 30
    if (slot.patterns && slot.patterns.includes(ex.movementPattern)) score += 40
    if (slot.category && ex.category === slot.category) score += 25
    if (preferMachine && ex.equipment.some((e) => MACHINE_OR_CABLE.has(e))) score += 22
    if (!preferMachine && ex.equipment.some((e) => e === 'barbell' || e === 'dumbbell')) score += 12
    if (preferStretch && STRETCH_HYPERTROPHY_IDS.has(ex.id)) score += 18
    return { ex, score }
  })
  scored.sort((a, b) => b.score - a.score || a.ex.nameKo.localeCompare(b.ex.nameKo, 'ko'))
  return scored[0]?.ex
}

/** 목표 · 주당 일수 · BMI · 환경 기반 맞춤 루틴 세트 생성 */
export function generateRoutines(list: Exercise[], profile: UserProfile): PlannedRoutine[] {
  const bmi = calcBmi(profile.heightCm, profile.weightKg)
  const preferMachine =
    profile.environment === 'gym' &&
    (bmi.category === 'obese' || profile.goal === 'fat_loss' || profile.level === 'beginner')
  const preferStretch = profile.goal === 'hypertrophy' || profile.level !== 'beginner'
  const useSupersets = profile.goal === 'fat_loss' || (profile.goal === 'hypertrophy' && profile.daysPerWeek >= 4)

  const envPool = list.filter((ex) => allowedByEnv(ex, profile.environment))
  const pool = envPool.length >= 10 ? envPool : list
  const templates = TEMPLATES[profile.daysPerWeek]
  const usedGlobal = new Set<string>()

  return templates.map((tpl) => {
    const usedToday = new Set<string>()
    const exerciseIds: string[] = []
    const supersetGroups: Record<string, string> = {}
    const targets: Record<string, ExerciseTarget> = {}

    for (const slot of tpl.slots) {
      const picked = pickForSlot(pool, slot, usedGlobal, usedToday, preferMachine, preferStretch)
      if (!picked) continue
      usedToday.add(picked.id)
      usedGlobal.add(picked.id)
      exerciseIds.push(picked.id)
      targets[picked.id] = recommendedTarget(picked, profile)
    }

    if (useSupersets && exerciseIds.length >= 2) {
      const [i, j] = tpl.supersetPair ?? [-1, -1]
      const validPair = i >= 0 && j >= 0 && i !== j && exerciseIds[i] && exerciseIds[j]
      const a = validPair ? i : exerciseIds.length - 2
      const b = validPair ? j : exerciseIds.length - 1
      supersetGroups[exerciseIds[a]] = 'A'
      supersetGroups[exerciseIds[b]] = 'A'
    }

    return {
      name: tpl.title,
      focus: tpl.focus,
      exerciseIds,
      supersetGroups,
      targets,
    }
  })
}

/** 부위별 주간 유효 세트 수 집계 (주근육 1.0 + 보조근육 0.5) */
export function summarizeWeeklyVolume(
  plans: PlannedRoutine[],
  list: Exercise[],
): { muscle: string; sets: number }[] {
  const counts = new Map<string, number>()
  for (const plan of plans) {
    for (const id of plan.exerciseIds) {
      const ex = list.find((e) => e.id === id)
      const t = plan.targets[id]
      if (!ex || !t) continue
      for (const m of ex.muscles.primary) {
        counts.set(m, (counts.get(m) ?? 0) + t.sets)
      }
      for (const m of ex.muscles.secondary ?? []) {
        counts.set(m, (counts.get(m) ?? 0) + t.sets * 0.5)
      }
    }
  }
  return Array.from(counts.entries())
    .map(([muscle, sets]) => ({ muscle, sets: Math.round(sets) }))
    .filter((x) => x.sets > 0)
    .sort((a, b) => b.sets - a.sets)
    .slice(0, 6)
}
