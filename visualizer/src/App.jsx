import { useMQTT } from './mqtt'
import OrientationCube from './OrientationCube'
import SensorGauges from './SensorGauges'
import UltrasonicView from './UltrasonicView'
import LiveTrace from './LiveTrace'
import JoystickView from './JoystickView'

export default function App() {
  const { connected, imu, ultrasonic, joystick, imuHz, demo, toggleDemo, brokerUrl } = useMQTT()

  const accelMag = imu
    ? Math.sqrt(imu.accel.x ** 2 + imu.accel.y ** 2 + imu.accel.z ** 2)
    : null

  return (
    <div className="app">
      {/* ---- Header ---- */}
      <header className="header">
        <div className="header-left">
          <div className={`status-dot ${connected ? 'online' : 'offline'}`} />
          <span className="status-text">
            {connected
              ? demo
                ? 'DEMO MODE'
                : 'CONNECTED'
              : 'DISCONNECTED'}
          </span>
          {!demo && !connected && (
            <span className="broker-url">{brokerUrl}</span>
          )}
        </div>
        <h1 className="header-title">WHEELCHAIR TELEMETRY</h1>
        <div className="header-right">
          <button
            className={`demo-btn ${demo ? 'active' : ''}`}
            onClick={toggleDemo}
          >
            {demo ? 'STOP DEMO' : 'DEMO'}
          </button>
          {imuHz > 0 && <span className="hz-badge">{imuHz} Hz</span>}
        </div>
      </header>

      {/* ---- Dashboard ---- */}
      <main className="dashboard">
        {/* IMU panel */}
        <section className="panel imu-panel">
          <div className="imu-layout">
            <div className="imu-left">
              <OrientationCube
                pitch={imu?.pitch ?? 0}
                roll={imu?.roll ?? 0}
                active={!!imu}
              />
            </div>
            <div className="imu-right">
              <SensorGauges accel={imu?.accel} gyro={imu?.gyro} />
            </div>
          </div>
          <div className="trace-row">
            <LiveTrace
              value={accelMag}
              color="#00d4ff"
              label="|ACCEL| m/s²"
            />
          </div>
        </section>

        {/* Ultrasonic panel */}
        <section className="panel us-panel">
          <UltrasonicView distance={ultrasonic?.distance ?? null} />
        </section>

        {/* Joystick panel */}
        <section className="panel joy-panel">
          <JoystickView joystick={joystick} />
        </section>
      </main>
    </div>
  )
}
