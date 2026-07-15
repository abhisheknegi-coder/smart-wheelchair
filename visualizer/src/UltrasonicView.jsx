/**
 * Forward-facing ultrasonic distance display.
 *
 * Zone thresholds (from config.h):
 *   < 30 cm  → STOP    (red)
 *   < 50 cm  → CAUTION (orange)
 *   ≥ 50 cm  → CLEAR   (green)
 *
 * Shows a horizontal bar with coloured zones, a marker at the current
 * distance, and a large numeric readout that glows in the zone colour.
 */
const MAX_DIST = 400

export default function UltrasonicView({ distance }) {
  const dist = distance ?? null
  const pct = dist !== null ? Math.min((dist / MAX_DIST) * 100, 100) : 0

  let zone = '—'
  let zoneColor = 'var(--text-dim)'
  if (dist !== null) {
    if (dist < 30) {
      zone = 'STOP'
      zoneColor = 'var(--danger)'
    } else if (dist < 50) {
      zone = 'CAUTION'
      zoneColor = 'var(--warning)'
    } else {
      zone = 'CLEAR'
      zoneColor = 'var(--safe)'
    }
  }

  return (
    <div className="ultrasonic-panel">
      <div className="us-header">
        <h3 className="panel-title">FORWARD DISTANCE</h3>
        <span className="us-zone" style={{ color: zoneColor }}>
          {zone}
        </span>
      </div>
      <div className="us-content">
        <div className="us-bar-area">
          <div className="us-bar-container">
            <div className="us-bar-track">
              {/* Danger zone 0—30 cm */}
              <div
                className="us-zone-marker danger"
                style={{ width: `${(30 / MAX_DIST) * 100}%` }}
              />
              {/* Caution zone 30—50 cm */}
              <div
                className="us-zone-marker caution"
                style={{
                  left: `${(30 / MAX_DIST) * 100}%`,
                  width: `${(20 / MAX_DIST) * 100}%`,
                }}
              />
              {dist !== null && (
                <>
                  {/* Filled region up to current distance */}
                  <div
                    className="us-fill"
                    style={{
                      width: `${pct}%`,
                      background: zoneColor,
                      opacity: 0.12,
                    }}
                  />
                  {/* Needle at current distance */}
                  <div
                    className="us-indicator"
                    style={{ left: `${pct}%` }}
                  >
                    <div
                      className="us-indicator-line"
                      style={{ background: zoneColor }}
                    />
                  </div>
                </>
              )}
            </div>
            {/* Scale ticks */}
            <div className="us-scale">
              {[0, 30, 50, 100, 200, 400].map(v => (
                <span
                  key={v}
                  style={{ left: `${(v / MAX_DIST) * 100}%` }}
                >
                  {v === 400 ? '400 cm' : v}
                </span>
              ))}
            </div>
          </div>
        </div>
        {/* Big number */}
        <div className="us-big-number" style={{ color: zoneColor }}>
          {dist !== null ? dist.toFixed(0) : '—'}
          <span className="us-big-unit">cm</span>
        </div>
      </div>
    </div>
  )
}
