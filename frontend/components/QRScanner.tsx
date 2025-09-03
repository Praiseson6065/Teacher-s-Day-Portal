'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import jsQR from 'jsqr'
import Cookies from 'js-cookie'

interface QRScannerProps {
  onScan: (data: string) => void
}

export default function QRScanner({ onScan }: QRScannerProps) {
  // Camera / scanning state separation so UI isn't ambiguous
  const [cameraActive, setCameraActive] = useState(false)
  const [scanningActive, setScanningActive] = useState(false)
  const [manualInput, setManualInput] = useState('')
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [debugInfo, setDebugInfo] = useState<string>('')
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanningRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  const log = (msg: string) => {
    // keep a trace for debugging UI
    console.log(msg)
    setDebugInfo(prev => (prev ? prev + '\n' + msg : msg))
  }

  // scan loop implemented as a stable callback
  const scanLoop = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !scanningRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')

    if (!context) {
      rafRef.current = requestAnimationFrame(scanLoop)
      return
    }

    const vw = video.videoWidth
    const vh = video.videoHeight

    // If video hasn't produced frames yet, retry
    if (!vw || !vh || video.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA) {
      rafRef.current = requestAnimationFrame(scanLoop)
      return
    }

    // match canvas size to video actual pixels to avoid scaling artifacts
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw
      canvas.height = vh
    }

    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
      const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' })

      if (code) {
        log(`QR detected: ${code.data}`)
        scanningRef.current = false
        setScanningActive(false)

        // Draw bounding box briefly
        try {
          context.strokeStyle = '#00FF00'
          context.lineWidth = Math.max(2, Math.min(canvas.width, canvas.height) * 0.01)
          const tl = code.location.topLeftCorner
          const br = code.location.bottomRightCorner
          context.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y)
        } catch (err) {
          // ignore drawing errors
        }

        // give very small delay so user sees highlight
        setTimeout(() => {
          onScan(code.data)
          toast.success('QR code scanned')
        }, 250)

        return
      }
    } catch (err: any) {
      console.error('scanLoop error', err)
      log(`scanLoop error: ${err?.message ?? err}`)
    }

    // continue scanning
    if (scanningRef.current) rafRef.current = requestAnimationFrame(scanLoop)
  }, [onScan])

  useEffect(() => {
    // cleanup on unmount
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop())
        streamRef.current = null
      }
      scanningRef.current = false
    }
  }, [])

  const enumerateCameras = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return
      const list = await navigator.mediaDevices.enumerateDevices()
      const cams = list.filter(d => d.kind === 'videoinput')
      setDevices(cams)
      if (!selectedDeviceId && cams.length > 0) setSelectedDeviceId(cams[0].deviceId)
      log(`Found ${cams.length} camera(s)`)
    } catch (err: any) {
      log('enumerateCameras error: ' + (err?.message ?? err))
    }
  }

  /**
   * startCamera:
   * - uses deviceId when provided
   * - assigns stream to the always-mounted <video> (so videoRef is present)
   * - waits for frames (loadedmetadata or first frame)
   */
  const startCamera = async (deviceId?: string | null) => {
    try {
      setCameraError(null)
      setPermissionDenied(false)
      log('startCamera: requesting media')

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API is not supported')
      }

      // stop previous stream if any
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop())
        streamRef.current = null
      }

      // prefer deviceId if provided, otherwise use facingMode ideal
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      }

      log(`getUserMedia constraints: ${JSON.stringify(constraints)}`)

      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      log(`stream obtained: id=${stream.id}, tracks=${stream.getVideoTracks().length}`)

      streamRef.current = stream

      // ensure the video element exists (we always render it in DOM)
      if (!videoRef.current) {
        // extremely defensive cleanup
        stream.getTracks().forEach(t => t.stop())
        streamRef.current = null
        throw new Error('Video element not available')
      }

      const video = videoRef.current
      video.muted = true
      video.autoplay = true
      video.playsInline = true

      // clear any previous srcObject
      try {
        // Some browsers require null assignment first
        video.srcObject = null
      } catch {}

      // set stream
      video.srcObject = stream

      // Some browsers don't immediately populate videoWidth — wait until frames arrive or timeout
      await new Promise<void>((resolve, reject) => {
        let settled = false
        const timeout = setTimeout(() => {
          if (settled) return
          settled = true
          reject(new Error('Timed out waiting for video frames'))
        }, 10000)

        const onLoadedMeta = () => {
          if (settled) return
          settled = true
          clearTimeout(timeout)
          log(`loadedmetadata: ${video.videoWidth}x${video.videoHeight}`)
          // try to play
          video
            .play()
            .then(() => {
              log('video.play() resolved')
              resolve()
            })
            .catch(playErr => {
              log('video.play() error: ' + (playErr as Error).message)
              // still resolve — sometimes autoplay policies block play but frames still arrive
              resolve()
            })
        }

        video.addEventListener('loadedmetadata', onLoadedMeta, { once: true })

        // fallback: if first frame arrives and readyState is enough
        const waitForFrame = () => {
          if (video.videoWidth > 0 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            if (settled) return
            settled = true
            clearTimeout(timeout)
            log(`frame detected: ${video.videoWidth}x${video.videoHeight}`)
            resolve()
            return
          }
          if (!settled) requestAnimationFrame(waitForFrame)
        }

        requestAnimationFrame(waitForFrame)
      })

      // update camera active state (UI shows controls, video remains present)
      setCameraActive(true)
      log('camera active')

      // ensure device list is updated
      enumerateCameras()

      toast.success('Camera started')
      setCameraError(null)
    } catch (err: any) {
      const errMsg = err?.message ?? String(err)
      log('startCamera error: ' + errMsg)
      setCameraError(errMsg)

      if (err?.name === 'NotAllowedError') {
        setPermissionDenied(true)
        toast.error('Camera permission denied. Please enable camera permissions.')
      } else if (err?.name === 'NotFoundError') {
        toast.error('No camera found.')
      } else {
        toast.error('Failed to start camera: ' + errMsg)
      }

      setCameraActive(false)
    }
  }

  const stopCamera = () => {
    log('stopCamera')
    scanningRef.current = false
    setScanningActive(false)

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        t.stop()
        log(`stopped track ${t.kind}`)
      })
      streamRef.current = null
    }

    if (videoRef.current) videoRef.current.srcObject = null
    setCameraActive(false)
    toast('Camera stopped')
  }

  const startScanning = () => {
    if (!cameraActive) {
      toast.error('Start the camera first')
      return
    }

    if (!videoRef.current) return

    scanningRef.current = true
    setScanningActive(true)
    // start the rAF loop
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(scanLoop)
  }

  const stopScanning = () => {
    scanningRef.current = false
    setScanningActive(false)
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (manualInput.trim()) {
      onScan(manualInput.trim())
      setManualInput('')
      toast.success('Manual QR processed')
    }
  }

  const isSignedQrToken = (s: string) => /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.trim())

  const getAuthToken = () => {
    const cookieToken = Cookies.get('token')
    const lsToken = (typeof window !== 'undefined') ? localStorage.getItem('token') : null
    return cookieToken || lsToken || null
  }

  const simulateScan = async () => {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8000'
    try {
      const authToken = getAuthToken()
      if (!authToken) {
        toast.error('Login as admin first (token not found).')
        log('simulateScan: no auth token in cookie/localStorage')
        return
      }
      log('simulateScan: using auth token')
      const res = await fetch(`${apiBase}/admin/users/?limit=1`, {
        headers: { Authorization: `Bearer ${authToken}` }
      })
      if (!res.ok) throw new Error(`Fetch users failed (${res.status})`)
      const users = await res.json()
      if (!users.length) throw new Error('No users available to simulate.')
      let qr = users[0].qr_code
      if (!qr) throw new Error('User has no QR code.')
      if (!isSignedQrToken(qr)) {
        toast('Legacy QR detected, attempting migration...', { icon: '⚙️' })
        // Trigger migration by requesting user QR endpoint (backend set to migrate on retrieval)
        const qrRes = await fetch(`${apiBase}/user/qr-code`, { headers: { Authorization: `Bearer ${authToken}` } })
        if (qrRes.ok) {
            const qrJson = await qrRes.json()
            if (qrJson.qr_code && isSignedQrToken(qrJson.qr_code)) {
              qr = qrJson.qr_code
              toast.success('Migration complete')
            } else {
              toast('Still legacy after migration attempt', { icon: '⚠️' })
            }
        }
      }
      onScan(qr)
      toast.success('Simulated scan (first user)')
    } catch (e: any) {
      toast.error('Simulation failed: ' + (e.message || e))
      log('simulateScan error: ' + (e.message || e))
    }
  }

  // if devices change, keep selectedDeviceId valid
  useEffect(() => {
    if (devices.length && !selectedDeviceId) setSelectedDeviceId(devices[0].deviceId)
  }, [devices, selectedDeviceId])

  // enumerate on mount
  useEffect(() => {
    enumerateCameras()
  }, [])

  return (
    <div className="card max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">QR Code Scanner</h2>

      <div className="space-y-6">
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Camera Scanner</h3>

          <div className="text-center">
            <p className="text-gray-600 mb-4">Use your device camera to scan QR codes</p>

            {cameraError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-800 text-sm">{cameraError}</p>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 mb-4">
              <select
                value={selectedDeviceId ?? ''}
                onChange={(e) => setSelectedDeviceId(e.target.value || null)}
                className="px-2 py-1 border rounded"
              >
                <option value="">Default camera</option>
                {devices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId}`}</option>
                ))}
              </select>

              <button
                onClick={() => startCamera(selectedDeviceId)}
                className="btn-primary"
              >
                Start Camera
              </button>

              <button
                onClick={() => enumerateCameras()}
                className="btn-secondary"
              >
                Refresh Cameras
              </button>

              <button
                onClick={() => stopCamera()}
                className="btn-secondary"
              >
                Stop Camera
              </button>
            </div>

            {permissionDenied && (
              <p className="text-sm text-yellow-700">Camera permission denied. Please allow it in your browser settings.</p>
            )}
          </div>

          {/* Video is always present in DOM so videoRef is never null (prevents race) */}
          <div className="space-y-4 mt-4">
            <div className="relative bg-black rounded-lg overflow-hidden">
              <video
                ref={videoRef}
                className="w-full max-w-md mx-auto block"
                playsInline
                muted
                style={{
                  minHeight: 300,
                  backgroundColor: '#000',
                  width: '100%',
                  height: 'auto',
                  objectFit: 'cover',
                  // hide visually when camera not active but keep mounted
                  visibility: cameraActive ? 'visible' : 'hidden',
                  pointerEvents: cameraActive ? 'auto' : 'none'
                }}
              />

              <canvas ref={canvasRef} className="hidden" />

              {scanningActive && cameraActive && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="border-2 border-green-400 rounded-lg" style={{ width: 200, height: 200, boxShadow: '0 0 0 9999px rgba(0,0,0,0.3)' }}>
                    <div className="w-full h-full border-2 border-dashed border-green-400 rounded-lg animate-pulse"></div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-center space-x-2 flex-wrap gap-2">
              {!scanningActive ? (
                <button onClick={startScanning} className="btn-primary">Start Scanning</button>
              ) : (
                <button onClick={stopScanning} className="btn-secondary">Stop Scanning</button>
              )}

              <button onClick={simulateScan} className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg">Simulate</button>
            </div>
          </div>
        </div>

        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Manual Input</h3>
          <p className="text-gray-600 mb-4">If camera scanning doesn't work, paste QR data here.</p>

          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label htmlFor="qr-input" className="block text-sm font-medium text-gray-700 mb-2">QR Code Data</label>
              <textarea id="qr-input" value={manualInput} onChange={(e) => setManualInput(e.target.value)} placeholder='Signed token: base64urlpayload.base64urlsig' className="w-full px-3 py-2 border rounded-lg h-24 resize-none" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary" disabled={!manualInput.trim()}>Process</button>
              <button type="button" onClick={() => setManualInput('')} className="btn-secondary">Clear</button>
            </div>
          </form>
        </div>

        {debugInfo && (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Debug Info</h3>
            <pre className="text-xs bg-gray-100 p-3 rounded overflow-auto max-h-40">{debugInfo}</pre>
            <div className="flex gap-2 mt-2">
              <button onClick={() => setDebugInfo('')} className="text-sm text-gray-500 hover:text-gray-700">Clear</button>
              <button onClick={() => navigator.clipboard?.writeText(debugInfo)} className="text-sm text-gray-500 hover:text-gray-700">Copy</button>
            </div>
          </div>
        )}

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd"/></svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-blue-800">Scanner Instructions</h3>
              <div className="mt-2 text-sm text-blue-700">
                <ul className="list-disc list-inside space-y-1">
                  <li>Allow camera permissions when prompted</li>
                  <li>Position the QR code clearly in the camera view</li>
                  <li>Ensure good lighting for better scan results</li>
                  <li>Use manual input if camera scanning fails</li>
                  <li>Check debug info for troubleshooting</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
