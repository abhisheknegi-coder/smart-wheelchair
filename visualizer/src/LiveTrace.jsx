import { useRef, useEffect } from 'react'

/**
 * Rolling line-chart rendered to a <canvas>.
 * Plots the last 200 data points with auto-ranging Y axis.
 * Draws on every new `value` — at 10 Hz this is more than smooth enough.
 */
const MAX_POINTS = 200

export default function LiveTrace({ value, color = '#00d4ff', label = '' }) {
  const canvasRef = useRef(null)
  const bufferRef = useRef([])
  const dimsRef = useRef({ w: 0, h: 0 })

  // Keep canvas backing-store in sync with its CSS size
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const container = canvas.parentElement

    const sync = () => {
      const rect = container.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      dimsRef.current = {
        w: Math.floor(rect.width * dpr),
        h: Math.floor(rect.height * dpr),
      }
      canvas.width = dimsRef.current.w
      canvas.height = dimsRef.current.h
    }

    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(container)
    return () => ro.disconnect()
  }, [])

  // Redraw on each incoming value
  useEffect(() => {
    if (value == null) return
    const buf = bufferRef.current
    buf.push(value)
    if (buf.length > MAX_POINTS) buf.shift()
    draw(buf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, color])

  function draw(buf) {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { w, h } = dimsRef.current
    if (w === 0 || h === 0) return
    const dpr = window.devicePixelRatio || 1

    ctx.clearRect(0, 0, w, h)

    // Subtle horizontal grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'
    ctx.lineWidth = dpr
    for (let i = 1; i < 4; i++) {
      const y = (h * i) / 4
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }

    if (buf.length < 2) return

    // Auto-range with padding
    let min = buf[0],
      max = buf[0]
    for (const v of buf) {
      if (v < min) min = v
      if (v > max) max = v
    }
    const range = max - min || 1
    const pad = range * 0.15

    // Data line
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5 * dpr
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = 0; i < buf.length; i++) {
      const x = (i / (MAX_POINTS - 1)) * w
      const y = h - ((buf[i] - min + pad) / (range + 2 * pad)) * h
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()

    // Soft glow pass
    ctx.globalAlpha = 0.15
    ctx.lineWidth = 6 * dpr
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  return (
    <div className="live-trace-container">
      {label && <span className="trace-label">{label}</span>}
      <canvas ref={canvasRef} className="live-trace" />
    </div>
  )
}
