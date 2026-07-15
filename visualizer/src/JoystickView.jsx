import { useMemo } from 'react'

const MAX_VAL = 2048  // Joystick range: -2048 to +2047

export default function JoystickView({ joystick }) {
  // Default to centered (0,0) when no data - this is the rest position
  const x = joystick?.x ?? 0
  const y = joystick?.y ?? 0
  const button = joystick?.button ?? false
  const active = joystick?.active ?? false
  const valid = joystick?.valid ?? false

  // Normalize to -1..1 range (firmware sends -2048 to +2047)
  const normX = Math.max(-1, Math.min(1, x / MAX_VAL))
  const normY = Math.max(-1, Math.min(1, y / MAX_VAL))

  // Calculate magnitude for color intensity
  const magnitude = Math.sqrt(normX ** 2 + normY ** 2)
  const clampedMag = Math.min(1, magnitude)

  // SVG positioning (center is 50,50, radius ~40)
  const dotX = 50 + normX * 38
  const dotY = 50 - normY * 38  // Inverted Y for screen coords

  // Direction arrow angle (0 = up, clockwise)
  const angle = Math.atan2(normX, normY) * (180 / Math.PI)

  const indicatorStyle = useMemo(() => ({
    transition: 'all 0.08s linear',
    filter: active ? `drop-shadow(0 0 ${6 + clampedMag * 8}px var(--accent))` : 'none',
  }), [active, clampedMag])

  return (
    <div className="joystick-panel">
      <div className="joy-header">
        <span className="panel-title">JOYSTICK</span>
        <div className="joy-status-badges">
          {button && <span className="joy-badge button-badge">BTN</span>}
          {active && <span className="joy-badge active-badge">ACTIVE</span>}
          {!valid && <span className="joy-badge invalid-badge">NO DATA</span>}
        </div>
      </div>

      <div className="joy-content">
        {/* Main joystick visualization */}
        <div className="joy-visual">
          <svg viewBox="0 0 100 100" className="joy-svg">
            {/* Outer ring */}
            <circle
              cx="50" cy="50" r="46"
              className="joy-ring-outer"
            />
            
            {/* Zone rings */}
            <circle
              cx="50" cy="50" r="30"
              className="joy-ring-mid"
            />
            <circle
              cx="50" cy="50" r="15"
              className="joy-ring-inner"
            />

            {/* Crosshairs */}
            <line x1="50" y1="4" x2="50" y2="96" className="joy-crosshair" />
            <line x1="4" y1="50" x2="96" y2="50" className="joy-crosshair" />

            {/* Cardinal labels */}
            <text x="50" y="12" className="joy-cardinal">FWD</text>
            <text x="50" y="94" className="joy-cardinal">REV</text>
            <text x="8" y="52" className="joy-cardinal joy-cardinal-left">L</text>
            <text x="92" y="52" className="joy-cardinal joy-cardinal-right">R</text>

            {/* Direction line from center */}
            {active && magnitude > 0.1 && (
              <line
                x1="50" y1="50"
                x2={dotX} y2={dotY}
                className="joy-direction-line"
                style={{ opacity: 0.4 + clampedMag * 0.4 }}
              />
            )}

            {/* Position indicator */}
            <circle
              cx={dotX}
              cy={dotY}
              r={active ? 6 + clampedMag * 2 : 5}
              className={`joy-indicator ${active ? 'active' : ''} ${button ? 'pressed' : ''}`}
              style={indicatorStyle}
            />

            {/* Center dot */}
            <circle cx="50" cy="50" r="2" className="joy-center-dot" />
          </svg>
        </div>

        {/* Numeric readouts */}
        <div className="joy-readouts">
          <div className="joy-axis-row">
            <span className="joy-axis-label">X</span>
            <div className="joy-axis-bar">
              <div className="joy-bar-track">
                <div className="joy-bar-center" />
                <div
                  className="joy-bar-fill"
                  style={{
                    left: normX >= 0 ? '50%' : `${50 + normX * 50}%`,
                    width: `${Math.abs(normX) * 50}%`,
                    background: 'var(--accent)',
                  }}
                />
              </div>
            </div>
            <span className="joy-axis-value">{x}</span>
          </div>

          <div className="joy-axis-row">
            <span className="joy-axis-label">Y</span>
            <div className="joy-axis-bar">
              <div className="joy-bar-track">
                <div className="joy-bar-center" />
                <div
                  className="joy-bar-fill"
                  style={{
                    left: normY >= 0 ? '50%' : `${50 + normY * 50}%`,
                    width: `${Math.abs(normY) * 50}%`,
                    background: 'var(--gyro-color)',
                  }}
                />
              </div>
            </div>
            <span className="joy-axis-value">{y}</span>
          </div>

          <div className="joy-magnitude-row">
            <span className="joy-mag-label">MAG</span>
            <span className="joy-mag-value" style={{ color: active ? 'var(--accent)' : 'var(--text-dim)' }}>
              {(clampedMag * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
