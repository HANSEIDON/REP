import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addBodyLog,
  deleteBodyLog,
  getProfile,
  listBodyLogs,
  saveProfile,
  type BodyLog,
} from '../data/db'
import { calcBmi } from '../data/routinePlanner'
import './body-stats.css'

type Metric = 'weightKg' | 'bmi' | 'smmKg' | 'bodyFatPct'

const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: 'weightKg', label: '체중', unit: 'kg' },
  { key: 'bmi', label: 'BMI', unit: '' },
  { key: 'smmKg', label: '골격근량', unit: 'kg' },
  { key: 'bodyFatPct', label: '체지방률', unit: '%' },
]

const shortDate = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric' })

export default function BodyStats() {
  const nav = useNavigate()
  const [logs, setLogs] = useState<BodyLog[]>([])
  const [heightStr, setHeightStr] = useState('175')
  const [weightStr, setWeightStr] = useState('72')
  const [smmStr, setSmmStr] = useState('')
  const [fatStr, setFatStr] = useState('')
  const [metric, setMetric] = useState<Metric>('weightKg')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const [prof, all] = await Promise.all([getProfile(), listBodyLogs()])
      setHeightStr(String(prof.heightCm))
      setWeightStr(String(all[0]?.weightKg ?? prof.weightKg))
      setLogs(all)
    })()
  }, [])

  const heightCm = (() => {
    const n = parseFloat(heightStr)
    return Number.isFinite(n) && n > 0 ? n : 175
  })()
  const weightKg = (() => {
    const n = parseFloat(weightStr)
    return Number.isFinite(n) && n > 0 ? n : 72
  })()

  const bmiInfo = useMemo(() => calcBmi(heightCm, weightKg), [heightCm, weightKg])

  async function handleSave() {
    if (saving) return
    setSaving(true)
    try {
      const smm = parseFloat(smmStr)
      const fat = parseFloat(fatStr)
      await addBodyLog({
        date: Date.now(),
        heightCm,
        weightKg,
        bmi: bmiInfo.bmi,
        ...(Number.isFinite(smm) && smm > 0 ? { smmKg: Math.round(smm * 10) / 10 } : {}),
        ...(Number.isFinite(fat) && fat > 0 ? { bodyFatPct: Math.round(fat * 10) / 10 } : {}),
      })
      const prof = await getProfile()
      await saveProfile({ ...prof, heightCm, weightKg })
      setLogs(await listBodyLogs())
      setSmmStr('')
      setFatStr('')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    await deleteBodyLog(id)
    setLogs(await listBodyLogs())
  }

  // 시간 오름차순 포인트 추출
  const points = useMemo(() => {
    const asc = [...logs].reverse()
    return asc
      .map((l) => ({
        id: l.id,
        date: l.date,
        val: l[metric],
      }))
      .filter((p): p is { id: number; date: number; val: number } => typeof p.val === 'number')
  }, [logs, metric])

  const meta = METRICS.find((m) => m.key === metric)!
  const latest = points[points.length - 1]
  const prev = points.length >= 2 ? points[points.length - 2] : undefined
  const delta = latest && prev ? Math.round((latest.val - prev.val) * 10) / 10 : null

  // SVG 차트 좌표 계산 (320 x 140)
  const chart = useMemo(() => {
    if (points.length === 0) return null
    const W = 320
    const H = 136
    const PAD_X = 18
    const PAD_Y = 18
    const vals = points.map((p) => p.val)
    const min = Math.min(...vals)
    const max = Math.max(...vals)
    const span = max - min || 1
    const coords = points.map((p, i) => {
      const x = points.length === 1 ? W / 2 : PAD_X + (i / (points.length - 1)) * (W - PAD_X * 2)
      const y =
        points.length === 1
          ? H / 2
          : H - PAD_Y - ((p.val - min) / span) * (H - PAD_Y * 2)
      return { x, y, val: p.val, date: p.date }
    })
    const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
    const area =
      coords.length >= 2
        ? `${line} L${coords[coords.length - 1].x.toFixed(1)},${H} L${coords[0].x.toFixed(1)},${H} Z`
        : ''
    return { W, H, coords, line, area }
  }, [points])

  return (
    <div className="screen page bs">
      <header className="bs__head">
        <button type="button" className="back" aria-label="뒤로" onClick={() => nav(-1)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="page__title bs__title">체성분 · BMI 추이</h1>
      </header>

      <section className="section bs__sec">
        <h2 className="section__title">오늘 체성분 입력</h2>
        <div className="bs__grid">
          <label className="bs__field">
            <span>키 (cm)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="175"
              value={heightStr}
              onChange={(e) => setHeightStr(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </label>
          <label className="bs__field">
            <span>체중 (kg)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="72"
              value={weightStr}
              onChange={(e) => setWeightStr(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </label>
          <label className="bs__field">
            <span>골격근량 (kg)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="선택 (예: 33.5)"
              value={smmStr}
              onChange={(e) => setSmmStr(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </label>
          <label className="bs__field">
            <span>체지방률 (%)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="선택 (예: 16.2)"
              value={fatStr}
              onChange={(e) => setFatStr(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </label>
        </div>

        <div className="bs__bmi-row">
          <span className="bs__bmi-v num">BMI {bmiInfo.bmi}</span>
          <span className="bs__bmi-b">{bmiInfo.label}</span>
        </div>

        <button type="button" className="cta" disabled={saving} onClick={() => void handleSave()}>
          {saving ? '저장 중…' : '체성분 기록 저장'}
        </button>
      </section>

      <section className="section bs__sec">
        <div className="bs__tabs" role="tablist" aria-label="지표 선택">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={metric === m.key}
              className={`bs__tab${metric === m.key ? ' is-on' : ''}`}
              onClick={() => setMetric(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {latest ? (
          <div className="bs__summary">
            <span className="bs__cur num">
              {latest.val}
              {meta.unit}
            </span>
            {delta !== null && (
              <span className={`bs__delta num${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`}>
                {delta > 0 ? `+${delta}` : delta}
                {meta.unit}
              </span>
            )}
          </div>
        ) : (
          <p className="hint">아직 {meta.label} 기록이 없습니다. 위에서 값을 입력해 보세요.</p>
        )}

        {chart && (
          <div className="bs__chart-wrap">
            <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className="bs__chart" role="img" aria-label={`${meta.label} 추이 그래프`}>
              <defs>
                <linearGradient id="bsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {chart.area && <path d={chart.area} fill="url(#bsGrad)" />}
              {chart.coords.length >= 2 && (
                <path d={chart.line} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              )}
              {chart.coords.map((c, idx) => (
                <g key={idx}>
                  <circle cx={c.x} cy={c.y} r="4.5" fill="var(--primary)" stroke="var(--surface)" strokeWidth="2" />
                  <text x={c.x} y={c.y - 10} textAnchor="middle" className="bs__pt-lbl">
                    {c.val}
                  </text>
                </g>
              ))}
            </svg>
            <div className="bs__dates num">
              <span>{shortDate.format(points[0].date)}</span>
              {points.length > 1 && <span>{shortDate.format(points[points.length - 1].date)}</span>}
            </div>
          </div>
        )}
      </section>

      {logs.length > 0 && (
        <section className="section bs__sec">
          <h2 className="section__title">기록 내역 ({logs.length})</h2>
          <ul className="bs__list">
            {logs.map((l) => (
              <li key={l.id} className="bs__item">
                <div className="bs__item-main">
                  <span className="bs__item-date">{shortDate.format(l.date)}</span>
                  <span className="bs__item-vals num">
                    {l.weightKg}kg · BMI {l.bmi}
                    {l.smmKg != null ? ` · 골격근 ${l.smmKg}kg` : ''}
                    {l.bodyFatPct != null ? ` · 체지방 ${l.bodyFatPct}%` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="bs__del"
                  aria-label="기록 삭제"
                  onClick={() => void handleDelete(l.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
