import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Exercise } from '../data/exerciseRepo'
import { exerciseThumb, getExercise } from '../data/exerciseRepo'
import { patternLabel, tipsForPattern } from '../data/howto'
import { LEVEL_KO, MUSCLE_KO } from '../data/labels'
import { MuscleMap } from '../components/MuscleMap'
import {
  detectAvailableGrips,
  GRIP_LABELS,
  gripLinkedExerciseId,
  resolveSubMuscles,
  type GripType,
} from '../data/muscleTargeting'

type Props = {
  exercise: Exercise
  exercises?: Exercise[]
  onClose: () => void
}

type Sample = { t: number; y: number }

export default function ExerciseSheet({ exercise, exercises = [], onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [closing, setClosing] = useState(false)
  const [height, setHeight] = useState(0)
  const [dragging, setDragging] = useState(false)

  const closingRef = useRef(false)
  const tyRef = useRef(0)
  const expandedHRef = useRef(0)
  const dragRef = useRef({ startY: 0, startTy: 0, samples: [] as Sample[] })
  const closeTimerRef = useRef(0)

  // 손가락 1:1 추적: transform을 ref로 DOM에 직접 쓰기
  const setTransform = (px: number) => {
    if (panelRef.current) panelRef.current.style.transform = `translate3d(0, ${px}px, 0)`
  }

  const measure = useCallback(() => {
    const expandedH = Math.round(window.innerHeight * 0.92)
    expandedHRef.current = expandedH
    return expandedH
  }, [])

  const openToTop = useCallback((expandedH: number) => {
    tyRef.current = 0
    setHeight(expandedH)
    if (panelRef.current) panelRef.current.style.transform = 'translate3d(0, 0, 0)'
  }, [])

  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    flushSync(() => {
      setDragging(false)
      setClosing(true)
    })
    tyRef.current = expandedHRef.current + 16
    if (panelRef.current) panelRef.current.style.transform = `translate3d(0, ${expandedHRef.current + 16}px, 0)`
    closeTimerRef.current = window.setTimeout(onClose, 340)
  }, [onClose])

  // enter animation + body scroll lock + resize tracking + focus restore
  useLayoutEffect(() => {
    const expandedH = measure()
    setHeight(expandedH)
    tyRef.current = expandedH + 16
    setTransform(expandedH + 16)

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus({ preventScroll: true })

    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      setReady(true)
      raf2 = requestAnimationFrame(() => {
        if (!closingRef.current) openToTop(expandedH)
      })
    })

    const onResize = () => {
      if (closingRef.current || dragRef.current.samples.length > 0) return
      openToTop(measure())
    }
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.removeEventListener('resize', onResize)
      document.body.style.overflow = prevOverflow
      window.clearTimeout(closeTimerRef.current)
      prevFocus?.focus({ preventScroll: true })
    }
  }, [measure, openToTop])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (closingRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      startY: e.clientY,
      startTy: tyRef.current,
      samples: [{ t: performance.now(), y: e.clientY }],
    }
    setDragging(true)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (d.samples.length === 0) return
    const next = Math.max(0, Math.min(d.startTy + (e.clientY - d.startY), expandedHRef.current))
    const now = performance.now()
    d.samples.push({ t: now, y: e.clientY })
    while (d.samples.length > 2 && d.samples[0].t < now - 100) d.samples.shift()
    tyRef.current = next
    if (panelRef.current) panelRef.current.style.transform = `translate3d(0, ${next}px, 0)`
  }

  const onPointerEnd = () => {
    const d = dragRef.current
    if (d.samples.length === 0) return
    const first = d.samples[0]
    const last = d.samples[d.samples.length - 1]
    const vel = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0
    const dy = tyRef.current - d.startTy
    d.samples = []
    flushSync(() => setDragging(false))

    if (dy > 100 || (dy > 40 && vel > 0.45)) {
      close()
    } else {
      openToTop(expandedHRef.current)
    }
  }

  const dragProps = {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
  }

  const gripCfg = detectAvailableGrips(exercise)
  const [grip, setGrip] = useState<GripType | undefined>(() => gripCfg?.defaultGrip)
  const [showEnd, setShowEnd] = useState(false)

  const linkedId = grip ? gripLinkedExerciseId(exercise, grip) : null
  const visualEx = (linkedId && getExercise(exercises, linkedId)) || exercise

  // 운동 탭(ExerciseDetail)과 동일한 start/end 교차 로직 재사용
  useEffect(() => {
    if (!visualEx.images.end) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => setShowEnd((v) => !v), 1250)
    return () => window.clearInterval(t)
  }, [visualEx.images.end, visualEx.id])

  const thumb = exerciseThumb(visualEx)
  const pattern = patternLabel(exercise.movementPattern)
  const tips = tipsForPattern(exercise.movementPattern)
  const subMuscles = resolveSubMuscles(exercise, grip)
  const primary = subMuscles.primary.map((m) => MUSCLE_KO[m] ?? m).join(', ')
  const secondary = subMuscles.secondary.map((m) => MUSCLE_KO[m] ?? m).join(', ')

  return (
    <div className="ex-sheet">
      <button
        type="button"
        className={`ex-sheet__backdrop${ready && !closing ? ' is-on' : ''}`}
        aria-label="운동 정보 닫기"
        onClick={close}
      />
      <div
        ref={panelRef}
        className={'ex-sheet__panel' + (ready && !dragging ? '' : ' ex-sheet__panel--dragging')}
        style={{ height }}
        role="dialog"
        aria-modal="true"
        aria-label={`${exercise.nameKo} 운동 정보`}
        tabIndex={-1}
      >
        <div className="ex-sheet__drag" {...dragProps}>
          <div className="ex-sheet__handle" />
        </div>
        <div className="ex-sheet__body" ref={bodyRef}>
          <div className="ex-sheet__media">
            {thumb ? (
              <img className="ex-sheet__media-img" src={thumb} alt={exercise.nameKo} />
            ) : (
              <span className="ex-sheet__media-initial" aria-hidden="true">
                {(exercise.nameKo || exercise.name).trim().charAt(0)}
              </span>
            )}
            {visualEx.images.end && (
              <img
                className={`ex-sheet__media-img ex-sheet__media-img--end ${showEnd ? 'is-on' : ''}`}
                src={visualEx.images.end}
                alt=""
              />
            )}
          </div>
          <div className="ex-sheet__head">
            <div className="ex-sheet__titlewrap">
              <p className="ex-sheet__title">{exercise.nameKo}</p>
              <p className="ex-sheet__alias">
                {exercise.name}
                {(exercise.aliases ?? []).length > 0 ? ` · ${(exercise.aliases ?? []).join(' / ')}` : ''}
              </p>
            </div>
          </div>
          {gripCfg && (
            <div className="ex-sheet__grips" role="radiogroup" aria-label="그립 선택">
              {gripCfg.grips.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={grip === g}
                  className={`ex-sheet__grip${grip === g ? ' is-on' : ''}`}
                  onClick={() => setGrip(g)}
                >
                  {GRIP_LABELS[g]}
                </button>
              ))}
            </div>
          )}
          <dl className="ex-sheet__rows">
            <div className="ex-sheet__row">
              <dt>패턴</dt>
              <dd>{pattern}</dd>
            </div>
            <div className="ex-sheet__row">
              <dt>장비</dt>
              <dd>{exercise.equipmentLabel}</dd>
            </div>
            <div className="ex-sheet__row">
              <dt>난이도</dt>
              <dd>{LEVEL_KO[exercise.level] ?? exercise.level}</dd>
            </div>
            {primary && (
              <div className="ex-sheet__row">
                <dt>주 타깃</dt>
                <dd>{primary}</dd>
              </div>
            )}
            {secondary && (
              <div className="ex-sheet__row">
                <dt>보조 타깃</dt>
                <dd>{secondary}</dd>
              </div>
            )}
          </dl>
          <div className="ex-sheet__map">
            <MuscleMap
              primary={subMuscles.primary}
              secondary={subMuscles.secondary}
              alsoTargets={exercise.muscles.alsoTargets}
            />
          </div>
          <section className="ex-sheet__tips">
            <h3>{pattern} · 수행 팁</h3>
            <ol>
              {tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
