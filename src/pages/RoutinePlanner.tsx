import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useExercises } from '../data/useExercises'
import { exerciseThumb, getExercise, substitutesFor } from '../data/exerciseRepo'
import {
  addRoutine,
  getProfile,
  getSettings,
  hasCustomRestSeconds,
  saveProfile,
  setRestSeconds,
  DEFAULT_PROFILE,
  type UserProfile,
} from '../data/db'
import {
  calcBmi,
  ENV_OPTIONS,
  generateRoutines,
  GOAL_OPTIONS,
  LEVEL_OPTIONS,
  summarizeWeeklyVolume,
  type PlannedRoutine,
} from '../data/routinePlanner'
import { MUSCLE_KO } from '../data/labels'
import './routine-planner.css'

const KG_TO_LB = 2.20462

export default function RoutinePlanner() {
  const nav = useNavigate()
  const exState = useExercises()
  const list = exState.status === 'ready' ? exState.list : []

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE)
  const [heightStr, setHeightStr] = useState(String(DEFAULT_PROFILE.heightCm))
  const [weightStr, setWeightStr] = useState(String(DEFAULT_PROFILE.weightKg))
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [plans, setPlans] = useState<PlannedRoutine[] | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void getProfile().then((p) => {
      setProfile(p)
      setHeightStr(String(p.heightCm))
      setWeightStr(String(p.weightKg))
    })
    void getSettings().then((s) => setUnit(s.unit))
  }, [])

  const bmi = useMemo(() => calcBmi(profile.heightCm, profile.weightKg), [profile.heightCm, profile.weightKg])

  function handleGenerate() {
    if (list.length === 0) return
    setPlans(generateRoutines(list, profile))
  }

  function handleSwapExercise(dayIdx: number, exIdx: number) {
    if (!plans) return
    const day = plans[dayIdx]
    const curId = day.exerciseIds[exIdx]
    const curEx = getExercise(list, curId)
    if (!curEx) return
    const subs = substitutesFor(list, curEx, 8).filter((s) => !day.exerciseIds.includes(s.id))
    const nextEx = subs[0]
    if (!nextEx) return

    const nextIds = [...day.exerciseIds]
    nextIds[exIdx] = nextEx.id

    const nextSupersets = { ...day.supersetGroups }
    if (nextSupersets[curId]) {
      nextSupersets[nextEx.id] = nextSupersets[curId]
      delete nextSupersets[curId]
    }

    const nextTargets = { ...day.targets }
    const oldTarget = nextTargets[curId]
    delete nextTargets[curId]
    nextTargets[nextEx.id] = oldTarget

    const nextPlans = [...plans]
    nextPlans[dayIdx] = {
      ...day,
      exerciseIds: nextIds,
      supersetGroups: nextSupersets,
      targets: nextTargets,
    }
    setPlans(nextPlans)
  }

  async function handleSaveAll() {
    if (!plans || saving) return
    setSaving(true)
    try {
      await saveProfile(profile)
      for (const p of plans) {
        await addRoutine(p.name, p.exerciseIds, p.supersetGroups)
        for (const exId of p.exerciseIds) {
          const target = p.targets[exId]
          if (target && !(await hasCustomRestSeconds(exId))) {
            await setRestSeconds(exId, target.restSeconds)
          }
        }
      }
      nav('/', { replace: true })
    } finally {
      setSaving(false)
    }
  }

  const dispWeight = (kg: number) => {
    if (kg === 0) return '맨몸'
    const v = unit === 'lb' ? Math.round(kg * KG_TO_LB * 2) / 2 : kg
    return `${v}${unit}`
  }

  return (
    <div className="screen page rp">
      <header className="rp__head">
        <button type="button" className="back" aria-label="뒤로" onClick={() => nav(-1)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="page__title rp__title">맞춤 루틴 추천</h1>
      </header>

      <section className="section rp__sec">
        <h2 className="section__title">신체 정보 & BMI</h2>
        <div className="rp__inputs">
          <label className="rp__field">
            <span className="rp__label">키 (cm)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="175"
              value={heightStr}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9.]/g, '')
                setHeightStr(raw)
                const n = parseFloat(raw)
                if (Number.isFinite(n) && n > 0) setProfile((p) => ({ ...p, heightCm: n }))
              }}
            />
          </label>
          <label className="rp__field">
            <span className="rp__label">몸무게 (kg)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="72"
              value={weightStr}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9.]/g, '')
                setWeightStr(raw)
                const n = parseFloat(raw)
                if (Number.isFinite(n) && n > 0) setProfile((p) => ({ ...p, weightKg: n }))
              }}
            />
          </label>
        </div>
        <div className="rp__bmi">
          <span className="rp__bmi-num num">BMI {bmi.bmi}</span>
          <span className={`rp__bmi-badge rp__bmi-badge--${bmi.category}`}>{bmi.label}</span>
          <Link to="/body" className="rp__body-link">골격근량·추이 입력 →</Link>
        </div>
        <p className="hint rp__hint">{bmi.advice}</p>
      </section>

      <section className="section rp__sec">
        <h2 className="section__title">운동 목표</h2>
        <div className="rp__grid">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.value}
              type="button"
              className={`rp__opt${profile.goal === g.value ? ' is-on' : ''}`}
              onClick={() => setProfile((p) => ({ ...p, goal: g.value }))}
            >
              <span className="rp__opt-t">{g.label}</span>
              <span className="rp__opt-d">{g.desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section rp__sec">
        <h2 className="section__title">주당 일수 · 환경 · 경력</h2>
        <div className="rp__days" role="radiogroup" aria-label="주당 운동 일수">
          {([2, 3, 4, 5, 6] as const).map((d) => (
            <button
              key={d}
              type="button"
              className={`rp__day${profile.daysPerWeek === d ? ' is-on' : ''}`}
              onClick={() => setProfile((p) => ({ ...p, daysPerWeek: d }))}
            >
              주 {d}일
            </button>
          ))}
        </div>

        <div className="rp__chips">
          {ENV_OPTIONS.map((e) => (
            <button
              key={e.value}
              type="button"
              className={`chip${profile.environment === e.value ? ' chip--on' : ''}`}
              onClick={() => setProfile((p) => ({ ...p, environment: e.value }))}
            >
              {e.label}
            </button>
          ))}
        </div>

        <div className="rp__chips">
          {LEVEL_OPTIONS.map((l) => (
            <button
              key={l.value}
              type="button"
              className={`chip${profile.level === l.value ? ' chip--on' : ''}`}
              onClick={() => setProfile((p) => ({ ...p, level: l.value }))}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>

      <button
        type="button"
        className="cta"
        disabled={exState.status !== 'ready'}
        onClick={handleGenerate}
      >
        맞춤 루틴 생성하기
      </button>

      {plans && (
        <section className="rp__results" aria-label="생성된 루틴 미리보기">
          <div className="section rp__science">
            <h2 className="section__title">과학 기반 설계 요약 (주간 유효 볼륨)</h2>
            <div className="rp__vol-chips">
              {summarizeWeeklyVolume(plans, list).map((v) => (
                <span key={v.muscle} className="rp__vol-chip num">
                  {MUSCLE_KO[v.muscle] ?? v.muscle} {v.sets}세트
                </span>
              ))}
            </div>
            <p className="hint rp__hint">
              대근육 주 2회+ 빈도 · 복합 우선 후 신장성 고립 배치 · RIR 기반 피로 관리 적용
            </p>
          </div>
          {plans.map((day, dIdx) => (
            <div key={day.name} className="section rp__day-card">
              <div className="rp__day-head">
                <h3 className="rp__day-title">{day.name}</h3>
                <span className="rp__day-focus">{day.focus}</span>
              </div>
              <ul className="rp__ex-list">
                {day.exerciseIds.map((exId, eIdx) => {
                  const ex = getExercise(list, exId)
                  if (!ex) return null
                  const t = day.targets[exId]
                  const ss = day.supersetGroups[exId]
                  return (
                    <li key={exId} className={`rp__ex${ss ? ' rp__ex--ss' : ''}`}>
                      <img className="rp__ex-thumb" src={exerciseThumb(ex)} alt="" loading="lazy" />
                      <div className="rp__ex-body">
                        <span className="rp__ex-name">
                          {ex.nameKo}
                          {ss && <span className="rp__ss-badge">슈퍼세트 {ss}</span>}
                        </span>
                        {t && (
                          <span className="rp__ex-meta num">
                            {t.sets}세트 × {t.reps}회 · {dispWeight(t.weightKg)} · {t.rir} · 휴식 {t.restSeconds}초
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="rp__swap"
                        onClick={() => handleSwapExercise(dIdx, eIdx)}
                        aria-label={`${ex.nameKo} 대체 운동으로 교체`}
                      >
                        교체
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}

          <button
            type="button"
            className="cta rp__save-all"
            disabled={saving}
            onClick={() => void handleSaveAll()}
          >
            {saving ? '저장 중…' : `내 루틴으로 저장 (${plans.length}개)`}
          </button>
        </section>
      )}
    </div>
  )
}
