/**
 * 3D orientation cube rendered with pure CSS transforms.
 * Rotates to match the wheelchair's pitch (forward/back tilt)
 * and roll (left/right tilt) in real-time.
 *
 * A fixed Y rotation (−25°) is applied as a viewing angle so
 * three faces are always visible, making the tilt intuitive to read.
 */
export default function OrientationCube({ pitch = 0, roll = 0, active = false }) {
  return (
    <div className="cube-wrapper">
      <div className={`cube-scene ${active ? 'active' : ''}`}>
        <div
          className="cube"
          style={{
            transform: `rotateY(-25deg) rotateX(${-pitch}deg) rotateZ(${roll}deg)`,
          }}
        >
          <div className="cube-face front">F</div>
          <div className="cube-face back">B</div>
          <div className="cube-face left">L</div>
          <div className="cube-face right">R</div>
          <div className="cube-face top">
            <span className="top-arrow">↑</span>
          </div>
          <div className="cube-face bottom" />
        </div>
      </div>
      <div className="orientation-readout">
        <div className="orient-item">
          <span className="orient-label">PITCH</span>
          <span className="orient-value">{pitch.toFixed(1)}°</span>
        </div>
        <div className="orient-item">
          <span className="orient-label">ROLL</span>
          <span className="orient-value">{roll.toFixed(1)}°</span>
        </div>
      </div>
    </div>
  )
}
