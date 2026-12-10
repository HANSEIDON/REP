import type { Exercise } from './exerciseRepo'

export type GripType = 'wide' | 'neutral' | 'underhand' | 'close'

export const GRIP_LABELS: Record<GripType, string> = {
  wide: '와이드 오버그립',
  neutral: '뉴트럴 그립',
  underhand: '언더그립',
  close: '클로즈 그립',
}

export interface GripConfig {
  defaultGrip: GripType
  grips: GripType[]
}

const EXCLUDED_PULL_IDS = ['upright-row', 'rowing-machine', 'renegade-row']

/** 그립 선택이 의미 있는 등 당기기(풀다운/풀업/로우) 운동 판별 */
export function detectAvailableGrips(ex: Exercise): GripConfig | null {
  const id = ex.id.toLowerCase()
  if (EXCLUDED_PULL_IDS.some((k) => id.includes(k))) return null

  if (id.includes('pulldown') && !id.includes('straight-arm')) {
    const defaultGrip: GripType = id.includes('close-grip')
      ? 'close'
      : id.includes('reverse-grip')
        ? 'underhand'
        : 'wide'
    return { defaultGrip, grips: ['wide', 'neutral', 'underhand', 'close'] }
  }

  if (id.includes('pull-up') || id === 'chin-up') {
    const defaultGrip: GripType =
      id === 'chin-up' ? 'underhand' : id.includes('neutral-grip') ? 'neutral' : 'wide'
    return { defaultGrip, grips: ['wide', 'neutral', 'underhand'] }
  }

  if (id.includes('row') && (ex.muscles.primary.includes('back') || ex.muscles.primary.includes('lats'))) {
    const defaultGrip: GripType = id.includes('reverse-grip')
      ? 'underhand'
      : id.includes('dumbbell') || id.includes('kettlebell') || id.includes('t-bar') || id.includes('machine-row')
        ? 'neutral'
        : 'wide'
    const grips: GripType[] =
      id.includes('dumbbell') || id.includes('kettlebell')
        ? ['neutral', 'wide']
        : ['wide', 'neutral', 'underhand']
    return { defaultGrip, grips }
  }

  return null
}

/** 이미 별도 그립 이미지가 존재하는 운동끼리 연결해 그립 전환 시 사진도 자동 연동 */
const GRIP_IMAGE_LINK: Record<string, Partial<Record<GripType, string>>> = {
  'lat-pulldown': {
    wide: 'lat-pulldown',
    close: 'close-grip-lat-pulldown',
    neutral: 'close-grip-lat-pulldown',
    underhand: 'reverse-grip-lat-pulldown',
  },
  'close-grip-lat-pulldown': {
    wide: 'lat-pulldown',
    close: 'close-grip-lat-pulldown',
    neutral: 'close-grip-lat-pulldown',
    underhand: 'reverse-grip-lat-pulldown',
  },
  'reverse-grip-lat-pulldown': {
    wide: 'lat-pulldown',
    close: 'close-grip-lat-pulldown',
    neutral: 'close-grip-lat-pulldown',
    underhand: 'reverse-grip-lat-pulldown',
  },
  'pull-up': {
    wide: 'pull-up',
    neutral: 'neutral-grip-pull-up',
    underhand: 'chin-up',
  },
  'neutral-grip-pull-up': {
    wide: 'pull-up',
    neutral: 'neutral-grip-pull-up',
    underhand: 'chin-up',
  },
  'chin-up': {
    wide: 'pull-up',
    neutral: 'neutral-grip-pull-up',
    underhand: 'chin-up',
  },
  'bent-over-row': {
    wide: 'bent-over-row',
    underhand: 'reverse-grip-barbell-row',
  },
  'reverse-grip-barbell-row': {
    wide: 'bent-over-row',
    underhand: 'reverse-grip-barbell-row',
  },
}

export function gripLinkedExerciseId(ex: Exercise, grip: GripType): string | null {
  return GRIP_IMAGE_LINK[ex.id]?.[grip] ?? null
}

export interface SubMuscleTarget {
  primary: string[]
  secondary: string[]
}

function dedup(arr: string[], exclude: Set<string> = new Set()): string[] {
  const out: string[] = []
  const seen = new Set(exclude)
  for (const x of arr) {
    if (!seen.has(x)) {
      seen.add(x)
      out.push(x)
    }
  }
  return out
}

/** 운동 ID/패턴/그립을 바탕으로 세부 타겟 근육(등 상부/광배/등 하부, 가슴 상/하, 어깨 전/측/후) 계산 */
export function resolveSubMuscles(ex: Exercise, grip?: GripType): SubMuscleTarget {
  const id = ex.id.toLowerCase()
  const basePrimary = [...ex.muscles.primary]
  const baseSecondary = [...(ex.muscles.secondary ?? [])]

  // 1) 그립이 지정된 등 당기기 운동
  if (grip && detectAvailableGrips(ex)) {
    const isHorizontal = id.includes('row')
    if (grip === 'wide') {
      const p = isHorizontal ? ['upper_back'] : ['lats', 'upper_back']
      const s = isHorizontal
        ? ['lats', 'shoulders_rear', 'biceps']
        : ['shoulders_rear', 'biceps']
      return { primary: p, secondary: dedup(s, new Set(p)) }
    }
    if (grip === 'neutral' || grip === 'close') {
      const p = ['lats']
      const s = ['upper_back', 'biceps', ...(isHorizontal ? ['shoulders_rear'] : [])]
      return { primary: p, secondary: dedup(s, new Set(p)) }
    }
    // underhand
    const p = ['lats']
    const s = ['biceps', 'upper_back']
    return { primary: p, secondary: dedup(s, new Set(p)) }
  }

  const mappedPrimary: string[] = []
  const mappedSecondary: string[] = []

  const mapBack = (isPrimary: boolean) => {
    if (
      id.includes('back-extension') ||
      id.includes('good-morning') ||
      id.includes('superman') ||
      (id.includes('deadlift') && !id.includes('sumo'))
    ) {
      return isPrimary ? 'lower_back' : 'lower_back'
    }
    if (
      id.includes('high-row') ||
      id.includes('t-bar') ||
      id.includes('pendlay') ||
      id.includes('bent-over') ||
      id.includes('seal-row') ||
      id.includes('inverted-row') ||
      id.includes('face-pull') ||
      id.includes('reverse-pec') ||
      id.includes('rear-delt') ||
      id.includes('shrug') ||
      id.includes('meadows')
    ) {
      return 'upper_back'
    }
    if (
      id.includes('pulldown') ||
      id.includes('pull-up') ||
      id.includes('chin-up') ||
      id.includes('pullover') ||
      id.includes('dumbbell-row') ||
      id.includes('kettlebell-row') ||
      id.includes('machine-row') ||
      id.includes('seated-cable-row')
    ) {
      return 'lats'
    }
    return isPrimary ? 'upper_back' : 'upper_back'
  }

  for (const m of basePrimary) {
    if (m === 'back') {
      mappedPrimary.push(mapBack(true))
    } else if (m === 'chest') {
      if (id.includes('incline') || id.includes('low-to-high')) mappedPrimary.push('chest_upper')
      else if (id.includes('decline') || id.includes('dip')) mappedPrimary.push('chest_lower')
      else mappedPrimary.push('chest')
    } else if (m === 'shoulders') {
      if (id.includes('rear') || id.includes('reverse-pec') || id.includes('reverse-fly') || id.includes('face-pull')) {
        mappedPrimary.push('shoulders_rear')
      } else if (id.includes('lateral') || id.includes('upright')) {
        mappedPrimary.push('shoulders_side')
      } else {
        mappedPrimary.push('shoulders_front')
      }
    } else {
      mappedPrimary.push(m)
    }
  }

  for (const m of baseSecondary) {
    if (m === 'back') mappedSecondary.push(mapBack(false))
    else if (m === 'chest') mappedSecondary.push('chest')
    else if (m === 'shoulders') {
      if (id.includes('row') || id.includes('pulldown') || id.includes('pull-up')) {
        mappedSecondary.push('shoulders_rear')
      } else {
        mappedSecondary.push('shoulders_front')
      }
    } else mappedSecondary.push(m)
  }

  // 가슴 인클라인/디클라인 및 어깨 프레스는 보조 세부 부위 추가
  if (mappedPrimary.includes('chest_upper')) mappedSecondary.push('shoulders_front', 'chest_lower')
  if (mappedPrimary.includes('chest_lower')) mappedSecondary.push('triceps')
  if (mappedPrimary.includes('shoulders_front') && id.includes('press')) mappedSecondary.push('shoulders_side')
  if (mappedPrimary.includes('lats') && id.includes('row')) mappedSecondary.push('upper_back')
  if (mappedPrimary.includes('upper_back') && id.includes('row')) mappedSecondary.push('lats')

  const pDedup = dedup(mappedPrimary)
  return {
    primary: pDedup,
    secondary: dedup(mappedSecondary, new Set(pDedup)),
  }
}

export function matchesSubMuscleFilter(ex: Exercise, sub: string): boolean {
  const resolved = resolveSubMuscles(ex)
  if (resolved.primary.includes(sub)) return true
  if (sub === 'lower_back' && ex.muscles.primary.includes('lower_back')) return true
  return false
}
