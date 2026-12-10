// 운동 마스터 데이터 레이어 — 번들 JSON (IndexedDB가 아닌 로컬 에셋)
// 이미지: /exercises/images/... (Workbox 런타임 캐시, 프리캐시 제외)
import { resolveSubMuscles, type GripType } from './muscleTargeting'

export interface ExerciseImages {
  start?: string
  mid?: string
  end?: string
  hold?: string
}

/** 대표 썸네일 (start → hold → mid 순) */
export function exerciseThumb(ex: Exercise): string {
  return ex.images.start ?? ex.images.hold ?? ex.images.mid ?? ''
}

export interface Exercise {
  id: string
  name: string
  nameKo: string
  aliases: string[]
  equipment: string[]
  equipmentLabel: string
  muscles: { primary: string[]; secondary: string[]; alsoTargets?: string[] }
  movementPattern: string
  category: string
  unilateral: boolean
  level: string
  view: string
  frames: string[]
  images: ExerciseImages
}

interface RawBundle {
  version?: string
  license?: string
  count?: number
  exercises: Exercise[]
  variants?: unknown[]
  equipment?: unknown[]
}

/**
 * 이미지 경로 정규화.
 * 번들 JSON의 images 경로가 상대경로(`images/xxx/start.webp`)로 저장되어 있어
 * 브라우저가 현재 URL 기준으로 해석하면 404가 발생한다.
 * 실제 파일 위치는 /exercises/images/... 이므로 절대경로로 통일한다.
 */
function fixImage(p?: string): string | undefined {
  if (!p) return p
  if (p.startsWith('http') || p.startsWith('/')) return p
  // 'images/...' -> '/exercises/images/...'
  return '/exercises/' + p
}

function fixImages(img: ExerciseImages): ExerciseImages {
  return {
    start: fixImage(img.start),
    mid: fixImage(img.mid),
    end: fixImage(img.end),
    hold: fixImage(img.hold),
  }
}

/** JSON 문자열을 Exercise 배열로 파싱 (순수 함수 — 테스트용) */
export function parseExercises(raw: string | RawBundle): Exercise[] {
  const data: RawBundle = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!Array.isArray(data.exercises)) throw new Error('exercises array missing')
  return data.exercises.map((ex) => ({ ...ex, images: fixImages(ex.images) }))
}

let cache: Exercise[] | null = null
let loadPromise: Promise<Exercise[]> | null = null

/** 번들된 exercises.json을 로드 (모듈 레벨 메모이즈) */
export function loadExercises(): Promise<Exercise[]> {
  if (loadPromise) return loadPromise
  loadPromise = fetch('/exercises/exercises.json')
    .then((r) => {
      if (!r.ok) throw new Error(`exercises.json fetch failed: ${r.status}`)
      return r.json() as Promise<RawBundle>
    })
    .then((data) => {
      cache = parseExercises(data)
      return cache
    })
    .catch((err) => {
      // 일시적 네트워크 실패가 이후 방문까지 붙지 않도록 다음 호출에서 재시도 가능하게 reset
      loadPromise = null
      throw err
    })
  return loadPromise
}

/** 로드 완료 시 동기 접근 (UI에서 안전하게) */
export function getExercisesSync(): Exercise[] | null {
  return cache
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[\s\u00a0]+/g, '')
}

function matches(ex: Exercise, q: string): boolean {
  const nq = norm(q)
  if (!nq) return true
  if (norm(ex.name).includes(nq)) return true
  if (norm(ex.nameKo).includes(nq)) return true
  return ex.aliases.some((a) => norm(a).includes(nq))
}

/** KO + EN + alias 검색 (대소문자·공백 무시) */
export function searchExercises(list: Exercise[], query: string): Exercise[] {
  const q = query.trim()
  if (!q) return list
  return list.filter((ex) => matches(ex, q))
}

export function filterByMuscle(list: Exercise[], muscle: string): Exercise[] {
  if (!muscle) return list
  return list.filter((ex) => ex.muscles.primary.includes(muscle))
}

export function filterByEquipment(list: Exercise[], equip: string): Exercise[] {
  if (!equip) return list
  return list.filter((ex) => ex.equipment.includes(equip))
}

/** 운동 유형: 전체 / 기구 운동 / 맨몸 운동 */
export type ExerciseType = 'all' | 'equipment' | 'bodyweight'

/** 세부 기구 필터 */
export type EquipGroup = 'all' | 'machine' | 'free' | 'cable' | 'bodyweight'

const MACHINE_EQUIPS = new Set(['machine', 'smith-machine', 'cardio-machine'])
const FREE_EQUIPS = new Set(['barbell', 'dumbbell', 'ez-bar', 'kettlebell', 'trap-bar', 'plate', 'landmine'])

export function filterByEquipGroup(list: Exercise[], group: EquipGroup): Exercise[] {
  if (group === 'all') return list
  if (group === 'bodyweight') return list.filter((ex) => ex.equipment.length === 0)
  if (group === 'machine') return list.filter((ex) => ex.equipment.some((e) => MACHINE_EQUIPS.has(e)))
  if (group === 'cable') return list.filter((ex) => ex.equipment.includes('cable'))
  return list.filter((ex) => ex.equipment.some((e) => FREE_EQUIPS.has(e)))
}

/**
 * 유형 필터. 분류 기준: equipment 배열이 비어 있으면 맨몸, 비어 있지 않으면 기구 운동.
 * (데이터셋에서 equipmentLabel "Bodyweight" 122개와 정확히 일치)
 */
export function filterByType(list: Exercise[], type: ExerciseType): Exercise[] {
  if (type === 'all') return list
  return list.filter((ex) => (type === 'equipment' ? ex.equipment.length > 0 : ex.equipment.length === 0))
}

export function getExercise(list: Exercise[], id: string): Exercise | undefined {
  return list.find((ex) => ex.id === id)
}

function actionFamily(ex: Exercise): string | null {
  const s = `${ex.id} ${ex.name}`.toLowerCase()
  if (s.includes('lateral-raise') || s.includes('lateral raise')) return 'lateral-raise'
  if (s.includes('pec-deck') || s.includes('fly') || s.includes('crossover')) return 'fly'
  if (s.includes('curl')) return 'curl'
  if (s.includes('pushdown') || s.includes('triceps-extension') || s.includes('skullcrusher') || s.includes('skull-crusher')) return 'triceps-ext'
  if (s.includes('pulldown') || s.includes('pull-up') || s.includes('chin-up')) return 'v-pull'
  if (s.includes('row')) return 'row'
  if (s.includes('leg-extension')) return 'leg-ext'
  if (s.includes('leg-curl')) return 'leg-curl'
  if (s.includes('calf')) return 'calf'
  if (s.includes('squat') || s.includes('leg-press')) return 'squat-press'
  if (s.includes('deadlift') || s.includes('hip-thrust') || s.includes('good-morning')) return 'hinge'
  if (s.includes('press') || s.includes('push-up') || s.includes('dip')) return 'press'
  return null
}

/**
 * 대체 운동: 역학적 패턴·동작 계열·분류·세부 타겟 근육 일치도·기구 다양성을 종합 점수화해 추천.
 * 1) 근력 운동(compound/isolation) 대체 시 스트레칭/모빌리티 제외
 * 2) 세부 주타겟 일치(+130), 첫 주근육(+120), 같은 movementPattern(+100), 같은 동작 계열(+90), 같은 category(+60), 세부 주근육 공유(+45/개), 주근육 일치(+25/개), 보조근육(+5/개), 각도(+20), 단측/양측(+8)
 * 3) 상위 limit개 선택 시 동일 주력 기구만 쏠리지 않도록 최대 2개까지 다양성 우선 배분 후 부족분 채움
 */
export function substitutesFor(list: Exercise[], ex: Exercise, limit = 6, grip?: GripType): Exercise[] {
  const primary = ex.muscles.primary
  if (primary.length === 0) return []
  const secondary = ex.muscles.secondary ?? []
  const main = primary[0]
  const targetSub = resolveSubMuscles(ex, grip)
  const subMain = targetSub.primary[0]
  const isStrength = ex.category === 'compound' || ex.category === 'isolation'
  const fam = actionFamily(ex)
  const isIncline = ex.id.includes('incline')
  const isDecline = ex.id.includes('decline')

  const scored = list
    .filter((s) => {
      if (s.id === ex.id) return false
      if (isStrength && (s.category === 'stretch' || s.category === 'mobility')) return false
      if (primary.some((m) => s.muscles.primary.includes(m))) return true
      const candSub = resolveSubMuscles(s)
      return targetSub.primary.some((m) => candSub.primary.includes(m))
    })
    .map((s) => {
      const candSub = resolveSubMuscles(s)
      const sharedPrimary = primary.filter((m) => s.muscles.primary.includes(m)).length
      const sharedSubPrimary = targetSub.primary.filter((m) => candSub.primary.includes(m)).length
      const sharedSecondary = secondary.filter((m) => (s.muscles.secondary ?? []).includes(m)).length
      let score = sharedPrimary * 25 + sharedSubPrimary * 45 + sharedSecondary * 5
      if (subMain && candSub.primary[0] === subMain) score += 130
      else if (subMain && candSub.primary.includes(subMain)) score += 40
      if (main && s.muscles.primary[0] === main) score += 120
      else if (main && s.muscles.primary.includes(main)) score += 30
      if (s.movementPattern === ex.movementPattern) score += 100
      if (fam && actionFamily(s) === fam) score += 90
      if (s.category === ex.category) score += 60
      if (s.unilateral === ex.unilateral) score += 8
      if (isIncline && s.id.includes('incline')) score += 20
      if (isDecline && s.id.includes('decline')) score += 20
      return { s, score }
    })
    .sort((a, b) => b.score - a.score || a.s.nameKo.localeCompare(b.s.nameKo, 'ko'))

  if (limit <= 2) return scored.slice(0, limit).map((x) => x.s)

  const picked: Exercise[] = []
  const usedIds = new Set<string>()
  const equipCounts = new Map<string, number>()

  for (const { s } of scored) {
    if (picked.length >= limit) break
    const eqKey = s.equipment[0] ?? 'bodyweight'
    const c = equipCounts.get(eqKey) ?? 0
    if (c < 2) {
      picked.push(s)
      usedIds.add(s.id)
      equipCounts.set(eqKey, c + 1)
    }
  }
  for (const { s } of scored) {
    if (picked.length >= limit) break
    if (!usedIds.has(s.id)) picked.push(s)
  }
  return picked
}
