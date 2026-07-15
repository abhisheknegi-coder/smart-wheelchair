/**
 * Bidirectional bar gauges for acceleration (m/s²) and gyroscope (°/s).
 * Each bar fills from center outward — left for negative, right for positive.
 * Colour-coded: cyan for accel, purple for gyro.
 */

function AxisBar({ label, value, max, color }) {
  const clamped = Math.max(-max, Math.min(max, value))
  const pct = (clamped / max) * 50 // -50 … +50 (% of track width)

  const barStyle =
    pct >= 0
      ? { left: '50%', width: `${pct}%` }
      : { left: `${50 + pct}%`, width: `${-pct}%` }

  return (
    <div className="axis-bar">
      <span className="axis-label">{label}</span>
      <div className="bar-track">
        <div className="bar-center-line" />
        <div className="bar-fill" style={{ ...barStyle, background: color }} />
      </div>
      <span className="axis-value">{value.toFixed(2)}</span>
    </div>
  )
}

export default function SensorGauges({ accel, gyro }) {
  const ax = accel?.x ?? 0
  const ay = accel?.y ?? 0
  const az = accel?.z ?? 0
  const gx = gyro?.x ?? 0
  const gy = gyro?.y ?? 0
  const gz = gyro?.z ?? 0

  return (
    <div className="sensor-gauges">
      <div className="gauge-group">
        <h3 className="gauge-title accel-title">
          ACCELERATION <span className="gauge-unit">m/s²</span>
        </h3>
        <AxisBar label="X" value={ax} max={20} color="var(--accel-color)" />
        <AxisBar label="Y" value={ay} max={20} color="var(--accel-color)" />
        <AxisBar label="Z" value={az} max={20} color="var(--accel-color)" />
      </div>
      <div className="gauge-group">
        <h3 className="gauge-title gyro-title">
          ANGULAR VELOCITY <span className="gauge-unit">°/s</span>
        </h3>
        <AxisBar label="X" value={gx} max={500} color="var(--gyro-color)" />
        <AxisBar label="Y" value={gy} max={500} color="var(--gyro-color)" />
        <AxisBar label="Z" value={gz} max={500} color="var(--gyro-color)" />
      </div>
    </div>
  )
}
