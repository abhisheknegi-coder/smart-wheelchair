import { useState, useEffect, useRef, useCallback } from 'react'
import mqtt from 'mqtt'

const BROKER_URL = `ws://${import.meta.env.VITE_MQTT_HOST || 'localhost'}:${import.meta.env.VITE_MQTT_PORT || '9001'}`

const TOPICS = {
  imu: 'wheelchair/001/sensors/imu',
  ultrasonic: 'wheelchair/001/sensors/ultrasonic',
  joystick: 'wheelchair/001/sensors/joystick',
}

export function useMQTT() {
  const [connected, setConnected] = useState(false)
  const [imu, setIMU] = useState(null)
  const [ultrasonic, setUltrasonic] = useState(null)
  const [joystick, setJoystick] = useState(null)
  const [imuHz, setIMUHz] = useState(0)
  const [demo, setDemo] = useState(false)
  const clientRef = useRef(null)
  const imuTimestamps = useRef([])
  const demoRef = useRef(null)

  useEffect(() => {
    if (demo) return

    let client
    try {
      client = mqtt.connect(BROKER_URL, {
        reconnectPeriod: 2000,
        connectTimeout: 5000,
      })
    } catch {
      return
    }
    clientRef.current = client

    client.on('connect', () => {
      setConnected(true)
      client.subscribe(Object.values(TOPICS))
    })
    client.on('close', () => setConnected(false))
    client.on('offline', () => setConnected(false))
    client.on('error', () => {})

    client.on('message', (topic, payload) => {
      try {
        const data = JSON.parse(payload.toString())
        if (topic === TOPICS.imu) {
          setIMU(data)
          const now = Date.now()
          const ts = imuTimestamps.current
          ts.push(now)
          while (ts.length > 0 && ts[0] < now - 2000) ts.shift()
          setIMUHz(ts.length > 1 ? Math.round(ts.length / 2) : 0)
        } else if (topic === TOPICS.ultrasonic) {
          setUltrasonic(data)
        } else if (topic === TOPICS.joystick) {
          setJoystick(data)
        }
      } catch { }
    })

    return () => {
      client.end(true)
      clientRef.current = null
    }
  }, [demo])

  useEffect(() => {
    if (!demo) {
      if (demoRef.current) clearInterval(demoRef.current)
      return
    }
    setConnected(true)
    let t = 0

    demoRef.current = setInterval(() => {
      t += 0.1

      // Organic pitch/roll oscillation
      const pitch = 8 * Math.sin(t * 0.7) + 3 * Math.sin(t * 2.1) + 1.5 * Math.cos(t * 3.4)
      const roll = 6 * Math.cos(t * 0.5) + 2 * Math.sin(t * 1.8) + Math.cos(t * 4.1)

      setIMU({
        timestamp: Math.floor(Date.now() / 1000),
        accel: {
          x: 0.4 * Math.sin(t * 1.1) + (Math.random() - 0.5) * 0.15,
          y: -0.3 * Math.cos(t * 0.8) + (Math.random() - 0.5) * 0.12,
          z: 9.81 + 0.2 * Math.sin(t * 1.5) + (Math.random() - 0.5) * 0.08,
        },
        gyro: {
          x: 15 * Math.cos(t * 0.7) + (Math.random() - 0.5) * 3,
          y: -10 * Math.sin(t * 0.5) + (Math.random() - 0.5) * 3,
          z: 5 * Math.sin(t * 1.2) + (Math.random() - 0.5) * 2,
        },
        pitch,
        roll,
      })

      if (Math.floor(t * 10) % 2 === 0) {
        const base = 120 + 80 * Math.sin(t * 0.15)
        const approach = Math.max(0, 60 * Math.sin(t * 0.4) - 25)
        const distance = Math.max(8, base - approach) + (Math.random() - 0.5) * 3
        setUltrasonic({
          timestamp: Math.floor(Date.now() / 1000),
          distance,
        })
      }

      // Joystick demo: movement with returns to center (rest state)
      const phase = t % 8  // 8-second cycle
      let joyX, joyY, joyButton
      
      if (phase < 1.5 || (phase > 4 && phase < 5.5)) {
        // Rest at center
        joyX = 0
        joyY = 0
        joyButton = false
      } else {
        // Active movement
        joyX = Math.round(1600 * Math.sin(t * 0.8) + 400 * Math.cos(t * 2.3))
        joyY = Math.round(1400 * Math.cos(t * 0.6) + 300 * Math.sin(t * 1.9))
        joyButton = Math.sin(t * 0.3) > 0.9
      }
      
      setJoystick({
        timestamp: Math.floor(Date.now() / 1000),
        rawX: 2048 + joyX,
        rawY: 2048 + joyY,
        x: joyX,
        y: joyY,
        button: joyButton,
        active: Math.abs(joyX) > 200 || Math.abs(joyY) > 200,
        valid: true,
      })

      setIMUHz(10)
    }, 100)

    return () => {
      if (demoRef.current) clearInterval(demoRef.current)
    }
  }, [demo])

  const toggleDemo = useCallback(() => {
    setDemo(d => !d)
    setIMU(null)
    setUltrasonic(null)
    setJoystick(null)
    setIMUHz(0)
    setConnected(false)
  }, [])

  return { connected, imu, ultrasonic, joystick, imuHz, demo, toggleDemo, brokerUrl: BROKER_URL }
}
