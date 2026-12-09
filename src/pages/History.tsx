import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  addRoutine,
  deleteWorkout,
  getSettings,
  getWorkoutWithSets,
  listRoutines,
  listSetsByWorkouts,
  listWorkouts,
  nextRoutineName,
  type Workout,
  type WorkoutSet,
} from '../data/db'
import { MuscleMap } from '../components/MuscleMap'
import { loadExercises, getExercise } from '../data/exerciseRepo'
import type { Exercise } from '../data/exerciseRepo'
import './pages.css'
import './history.css'

const dateFmt = new Intl.DateTimeFormat('ko-KR', {
  month: 'short',
  day: 'numeric',
  weekday: 'short',
})
const timeFmt = new Intl.DateTimeFormat('ko-KR', {
  hour: 'numeric',
  minute: '2-digit',
})

function fmtKg(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

interface Detail {
  workout: Workout
  sets: WorkoutSet[]
  exs: Exercise[]
  prs: Set<string>
}

export default function History() {
  const { pathname } = useLocation()
  const nav = useNavigate()
  const [workouts, setWorkouts] = useState<Workout[] | null>(null)
  const [exList, setExList] = useState<Exercise[] | null>(null)
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [err, setErr] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [busy, setBusy] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [weekMuscles, setWeekMuscles] = useState<{
    primary: string[]
    secondary: string[]
    doneSets: number
  } | null>(null)
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  useEffect(() => {
    if (pathname !== '/history') return
    let live = true
    void Promise.all([listWorkouts(), loadExercises(), getSettings()])
      .then(async ([w, e, s]) => {
        if (!live) return
        const ended = w.filter((x) => x.endedAt != null)
        setWorkouts(ended)
        setExList(e)
        setUnit(s.unit)

        // 이번 주 자극 부위 히트맵 계산
        const now = new Date()
        const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime()
        const inWeek = ended.filter((x) => x.startedAt >= weekStart)
        if (inWeek.length === 0) {
          setWeekMuscles({ primary: [], secondary: [], doneSets: 0 })
          return
        }
        const setsMap = await listSetsByWorkouts(inWeek.map((x) => x.id))
        if (!live) return
        const score = new Map<string, number>()
        let doneSets = 0
        for (const wk of inWeek) {
          const rows = setsMap.get(wk.id) ?? []
          for (const row of rows) {
            if (!row.done) continue
            doneSets++
            const ex = getExercise(e, row.exerciseId)
            if (!ex) continue
            for (const m of ex.muscles.primary) {
              score.set(m, (score.get(m) ?? 0) + 1)
            }
            for (const m of ex.muscles.secondary) {
              score.set(m, (score.get(m) ?? 0) + 0.5)
            }
          }
        }
        const primary: string[] = []
        const secondary: string[] = []
        for (const [m, sc] of score.entries()) {
          if (sc >= 3) primary.push(m)
          else if (sc > 0) secondary.push(m)
        }
        setWeekMuscles({ primary, secondary, doneSets })
      })
      .catch((e) => {
        if (live) setErr(String(e))
      })
    return () => {
      live = false
    }
  }, [pathname])

  // 월간 캘린더 데이터
  const calData = useMemo(() => {
    const { y, m } = calMonth
    const firstDay = new Date(y, m, 1).getDay()
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const dayCounts = new Map<number, number>()
    const dayWorkoutId = new Map<number, number>()
    let monthCount = 0
    if (workouts) {
      for (const w of workouts) {
        const d = new Date(w.startedAt)
        if (d.getFullYear() === y && d.getMonth() === m) {
          const day = d.getDate()
          dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1)
          if (!dayWorkoutId.has(day)) dayWorkoutId.set(day, w.id)
          monthCount++
        }
      }
    }
    const today = new Date()
    const isThisMonth = today.getFullYear() === y && today.getMonth() === m
    return {
      y,
      m,
      firstDay,
      daysInMonth,
      dayCounts,
      dayWorkoutId,
      monthCount,
      todayDate: isThisMonth ? today.getDate() : -1,
    }
  }, [calMonth, workouts])

  // 주간 요약 (이번 주 일요일 기준 — Home과 동일)
  const week = useMemo(() => {
    if (!workouts) return null
    const now = Date.now()
    const d = new Date(now)
    const day = d.getDay() // 일=0
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day)
    const inWeek = workouts.filter((w) => w.startedAt >= start.getTime())
    return {
      count: inWeek.length,
      sets: inWeek.reduce((acc, w) => acc + w.exerciseIds.length, 0),
    }
  }, [workouts])

  const nameOf = useCallback(
    (id: string) => {
      if (!exList) return id
      const e = getExercise(exList, id)
      return e?.nameKo ?? e?.name ?? id
    },
    [exList],
  )

  const openDetail = useCallback(
    async (id: number) => {
      const w = await getWorkoutWithSets(id)
      if (!w) return
      const list = await loadExercises()
      const exs = w.workout.exerciseIds
        .map((e) => getExercise(list, e))
        .filter((e): e is Exercise => Boolean(e))
      // PR: 다른 기록의 같은 운동 최대 중량과 비교
      const prs = new Set<string>()
      const others = (await listWorkouts()).filter((o) => o.id !== id)
      for (const ex of exs) {
        const exId = ex.id
        const here = w.sets
          .filter((s) => s.exerciseId === exId && s.weightKg > 0)
          .reduce((m, s) => Math.max(m, s.weightKg), 0)
        if (!here) continue
        let best = 0
        for (const o of others) {
          if (!o.exerciseIds.includes(exId)) continue
          const ow = await getWorkoutWithSets(o.id)
          if (!ow) continue
          for (const s of ow.sets) {
            if (s.exerciseId === exId && s.weightKg > best) best = s.weightKg
          }
        }
        if (here > best) prs.add(exId)
      }
      setDetail({ workout: w.workout, sets: w.sets, exs, prs })
    },
    [],
  )

  const remove = useCallback(
    async (id: number) => {
      if (busy) return
      setBusy(true)
      try {
        await deleteWorkout(id)
        setDetail(null)
        setWorkouts((await listWorkouts()).filter((x) => x.endedAt != null))
      } finally {
        setBusy(false)
      }
    },
    [busy],
  )

  if (err) return <div className="page state-msg state-msg--err">{err}</div>

  if (detail) {
    const { workout, sets, exs, prs } = detail
    const factor = unit === 'lb' ? 2.20462 : 1
    const disp = (kg: number) => (unit === 'lb' ? Math.round(kg * factor * 2) / 2 : kg)
    const volume = sets.reduce((a, s) => a + disp(s.weightKg) * s.reps, 0)
    const done = sets.filter((s) => s.done).length
    const dur = workout.endedAt
      ? Math.max(1, Math.round((workout.endedAt - workout.startedAt) / 60000))
      : null
    return (
      <div className="page h">
        <div className="h__head">
          <button type="button" className="h__back" onClick={() => setDetail(null)}>
            ← 기록
          </button>
          <span className="h__date">
            {dateFmt.format(workout.startedAt)} {timeFmt.format(workout.startedAt)}
          </span>
        </div>

        <div className="h__stats">
          <div className="h__stat">
            <span className="h__stat-n num">{exs.length}</span>
            <span className="h__stat-l">운동</span>
          </div>
          <div className="h__stat">
            <span className="h__stat-n num">{sets.length}</span>
            <span className="h__stat-l">세트</span>
          </div>
          <div className="h__stat">
            <span className="h__stat-n num">{fmtKg(volume)}</span>
            <span className="h__stat-l">{unit} 볼륨</span>
          </div>
          <div className="h__stat">
            <span className="h__stat-n num">{dur == null ? '—' : dur}</span>
            <span className="h__stat-l">분</span>
          </div>
        </div>

        <p className="h__meta">
          완료 {done}/{sets.length} 세트
        </p>

        <div className="h__exs">
          {exs.map((ex, i) => {
            const rows = sets.filter((s) => s.exerciseId === ex.id)
            return (
              <section key={ex.id} className="h__ex" aria-label={ex.nameKo}>
                <header className="h__ex-head">
                  <h2 className="h__ex-name">
                    {i + 1}. {ex.nameKo}
                    {prs.has(ex.id) && <span className="h__pr">PR</span>}
                  </h2>
                  <span className="h__ex-sub num">{fmtKg(disp(rows.reduce((a, s) => Math.max(a, s.weightKg), 0)))}{unit}</span>
                </header>
                <ul className="h__sets">
                  {rows.map((s) => (
                    <li key={s.id} className={`h__set${s.done ? ' h__set--done' : ''}`}>
                      <span className="h__set-no num">{s.order}</span>
                      <span className="h__set-v num">
                        {fmtKg(disp(s.weightKg))}{unit} × {s.reps}
                      </span>
                      <span className="h__set-mark">{s.done ? '✓' : ''}</span>
                    </li>
                  ))}
                </ul>
                {workout.exNotes?.[ex.id] ? (
                  <p className="h__note">{workout.exNotes[ex.id]}</p>
                ) : null}
              </section>
            )
          })}
        </div>

        {workout.notes ? <p className="h__note h__note--all">메모: {workout.notes}</p> : null}

        <div className="h__actions">
          <button
            type="button"
            className="h__act h__act--primary"
            disabled={busy || exs.length === 0}
            onClick={() => nav(`/log?from=${workout.id}`)}
          >
            이대로 다시 운동
          </button>
          <button
            type="button"
            className="h__act"
            disabled={busy || exs.length === 0}
            onClick={async () => {
              if (busy) return
              setBusy(true)
              setSavedMsg('')
              try {
                const existing = await listRoutines()
                const base = workout.routineName?.trim()
                const name = base ? `${base} (복사)` : nextRoutineName(existing)
                await addRoutine(name, workout.exerciseIds, workout.supersetGroups)
                setSavedMsg(`'${name}' 루틴에 저장했습니다`)
              } finally {
                setBusy(false)
              }
            }}
          >
            루틴으로 저장
          </button>
        </div>
        {savedMsg && <p className="h__saved">{savedMsg}</p>}

        <button
          type="button"
          className="h__del"
          disabled={busy}
          onClick={() => {
            if (window.confirm('이 기록을 삭제할까요? 되돌릴 수 없습니다.')) void remove(workout.id)
          }}
        >
          삭제
        </button>
      </div>
    )
  }

  if (!workouts || !exList) return <div className="page state-msg">불러오는 중…</div>

  return (
    <div className="page">
      <div>
        <h1 className="page__title">기록</h1>
        <p className="page__sub">
          {week && week.count > 0 ? `이번 주 ${week.count}회 운동` : '이전 운동 세션'}
        </p>
      </div>

      <Link to="/body" className="h-body-link">
        <span>체성분 · BMI · 골격근량 추이</span>
        <span>보기 →</span>
      </Link>

      {weekMuscles && (
        <section className="section h-heatmap" aria-label="이번 주 자극 부위">
          <div className="h-heatmap__head">
            <h2 className="h-sec-title">이번 주 자극 부위</h2>
            <span className="h-heatmap__badge num">{weekMuscles.doneSets}세트</span>
          </div>
          {weekMuscles.doneSets > 0 ? (
            <div className="h-heatmap__body">
              <MuscleMap
                primary={weekMuscles.primary}
                secondary={weekMuscles.secondary}
                className="h-heatmap__map"
              />
              <div className="h-heatmap__legend">
                <span><i className="h-heatmap__dot h-heatmap__dot--p" />3세트 이상</span>
                <span><i className="h-heatmap__dot h-heatmap__dot--s" />1~2세트</span>
              </div>
            </div>
          ) : (
            <p className="empty" style={{ padding: 'var(--sp-4) 0' }}>
              이번 주 완료된 세트가 아직 없습니다.
            </p>
          )}
        </section>
      )}

      <section className="section h-cal" aria-label="월간 운동 캘린더">
        <div className="h-cal__head">
          <button
            type="button"
            className="h-cal__nav"
            aria-label="이전 달"
            onClick={() =>
              setCalMonth((prev) =>
                prev.m === 0 ? { y: prev.y - 1, m: 11 } : { y: prev.y, m: prev.m - 1 },
              )
            }
          >
            ‹
          </button>
          <span className="h-cal__title">
            {calData.y}년 {calData.m + 1}월
            <em className="h-cal__count num">{calData.monthCount}회</em>
          </span>
          <button
            type="button"
            className="h-cal__nav"
            aria-label="다음 달"
            onClick={() =>
              setCalMonth((prev) =>
                prev.m === 11 ? { y: prev.y + 1, m: 0 } : { y: prev.y, m: prev.m + 1 },
              )
            }
          >
            ›
          </button>
        </div>
        <div className="h-cal__grid h-cal__dow" aria-hidden="true">
          {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="h-cal__grid">
          {Array.from({ length: calData.firstDay }).map((_, i) => (
            <span key={`empty-${i}`} className="h-cal__cell h-cal__cell--empty" />
          ))}
          {Array.from({ length: calData.daysInMonth }).map((_, idx) => {
            const day = idx + 1
            const cnt = calData.dayCounts.get(day) ?? 0
            const wid = calData.dayWorkoutId.get(day)
            const isToday = day === calData.todayDate
            return (
              <button
                key={day}
                type="button"
                disabled={!wid}
                onClick={() => {
                  if (wid) {
                    setSavedMsg('')
                    void openDetail(wid)
                  }
                }}
                className={`h-cal__cell num${cnt > 0 ? ' h-cal__cell--on' : ''}${isToday ? ' h-cal__cell--today' : ''}`}
                aria-label={`${calData.m + 1}월 ${day}일${cnt > 0 ? ` ${cnt}회 운동` : ''}`}
              >
                <span>{day}</span>
                {cnt > 1 && <i className="h-cal__multi">{cnt}</i>}
              </button>
            )
          })}
        </div>
      </section>

      {workouts.length === 0 ? (
        <div className="section">
          <p className="empty" style={{ padding: 'var(--sp-6)' }}>
            아직 기록이 없습니다. 첫 세트를 시작해 보세요.
          </p>
        </div>
      ) : (
        <ol className="h-list">
          {workouts.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className="h-item"
                onClick={() => void openDetail(w.id)}
              >
                <span className="h-item__date">
                  {dateFmt.format(w.startedAt)} {timeFmt.format(w.startedAt)}
                </span>
                <span className="h-item__names">
                  {w.exerciseIds.slice(0, 3).map((id) => nameOf(id)).join(' · ')}
                  {w.exerciseIds.length > 3 ? ` 외 ${w.exerciseIds.length - 3}개` : ''}
                </span>
                <span className="h-item__n">
                  {w.routineName ?? <span className="num">{w.exerciseIds.length}운동</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
