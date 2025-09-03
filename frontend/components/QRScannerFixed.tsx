'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { toast } from 'react-hot-toast'
import jsQR from 'jsqr'

interface QRScannerProps {
  onScan: (data: string) => void
}

export default function QRScanner({ onScan }: QRScannerProps) {
  const [isScanning, setIsScanning] = useState(false)
  const [manualInput, setManualInput] = useState('')
  const [useCamera, setUseCamera] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [debugInfo, setDebugInfo] = useState<string>('')
  
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanningRef = useRef<boolean>(false)

  const updateDebugInfo = (info: string) => {
    console.log(info)
    setDebugInfo(prev => prev + '\n' + info)
  }

  const scanQRCode = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !scanningRef.current) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')

    if (!context || video.readyState !== video.HAVE_ENOUGH_DATA) {
      requestAnimationFrame(scanQRCode)
      return
    }

    // Set canvas size to match video
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
      
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert"
      })

      if (code) {
        scanningRef.current = false
        setIsScanning(false)
        updateDebugInfo(`QR Code detected: ${code.data}`)
        onScan(code.data)
        toast.success('QR Code scanned successfully!')
        return
      }
      
      // Continue scanning
      if (scanningRef.current) {
        requestAnimationFrame(scanQRCode)
      }
    } catch (error) {
      console.error('Error during QR scan:', error)
      if (scanningRef.current) {
        requestAnimationFrame(scanQRCode)
      }
    }
  }, [onScan])

  useEffect(() => {
    return () => {
      // Cleanup camera stream when component unmounts
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
        streamRef.current = null
      }
      scanningRef.current = false
    }
  }, [])

  const startCamera = async () => {
    try {
      updateDebugInfo('Starting camera...')
      setCameraError(null)
      setIsScanning(true)
      
      // Check if camera API is available
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera API not supported in this browser')
      }
      
      // Stop any existing stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
        streamRef.current = null
      }
      
      updateDebugInfo('Requesting camera access...')
      
      // Request camera stream with basic constraints
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { min: 320, ideal: 640, max: 1920 },
          height: { min: 240, ideal: 480, max: 1080 },
          facingMode: { ideal: 'environment' }
        },
        audio: false
      })
      
      updateDebugInfo(`Camera stream obtained: ${stream.id}`)
      updateDebugInfo(`Video tracks: ${stream.getVideoTracks().length}`)
      
      streamRef.current = stream
      
      if (!videoRef.current) {
        throw new Error('Video element not available')
      }
      
      const video = videoRef.current
      
      // Clear any previous src
      video.srcObject = null
      
      // Set the stream
      video.srcObject = stream
      
      updateDebugInfo('Video stream assigned')
      
      // Wait for the video to be ready
      return new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Video loading timeout'))
        }, 10000)
        
        const onLoadedMetadata = () => {
          updateDebugInfo(`Video metadata loaded: ${video.videoWidth}x${video.videoHeight}`)
          
          video.play()
            .then(() => {
              updateDebugInfo('Video playing successfully')
              clearTimeout(timeout)
              setUseCamera(true)
              setIsScanning(false)
              resolve()
            })
            .catch((playError) => {
              updateDebugInfo(`Video play error: ${playError.message}`)
              clearTimeout(timeout)
              reject(playError)
            })
        }
        
        const onError = (e: Event) => {
          updateDebugInfo(`Video error: ${e}`)
          clearTimeout(timeout)
          reject(new Error('Video element error'))
        }
        
        video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true })
        video.addEventListener('error', onError, { once: true })
        
        // Force load
        video.load()
      }).then(() => {
        toast.success('Camera started successfully!')
      })
      
    } catch (error: any) {
      const errorMsg = error.message || 'Unknown camera error'
      updateDebugInfo(`Camera error: ${errorMsg}`)
      setCameraError(errorMsg)
      
      if (error.name === 'NotAllowedError') {
        toast.error('Camera permission denied. Please allow camera access.')
      } else if (error.name === 'NotFoundError') {
        toast.error('No camera found on this device.')
      } else if (error.name === 'NotReadableError') {
        toast.error('Camera is being used by another application.')
      } else {
        toast.error(`Camera error: ${errorMsg}`)
      }
      
      setIsScanning(false)
      setUseCamera(false)
    }
  }

  const stopCamera = () => {
    scanningRef.current = false
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop()
        updateDebugInfo(`Stopped track: ${track.kind}`)
      })
      streamRef.current = null
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    
    setIsScanning(false)
    setUseCamera(false)
    updateDebugInfo('Camera stopped')
  }

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (manualInput.trim()) {
      onScan(manualInput.trim())
      setManualInput('')
      toast.success('QR code processed!')
    }
  }

  const simulateScan = () => {
    const mockQRData = JSON.stringify({
      user_id: 1,
      email: "test@example.com",
      roll_number: "2021001",
      type: "teachers_day_validation"
    })
    onScan(mockQRData)
  }

  return (
    <div className="card max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">QR Code Scanner</h2>
      
      <div className="space-y-6">
        {/* Camera Scanner */}
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Camera Scanner</h3>
          
          {!useCamera ? (
            <div className="text-center">
              <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <p className="text-gray-600 mb-4">Use your device camera to scan QR codes</p>
              
              {cameraError && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800 text-sm">{cameraError}</p>
                </div>
              )}
              
              <button
                onClick={startCamera}
                disabled={isScanning}
                className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isScanning ? 'Starting Camera...' : 'Start Camera'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <video
                  ref={videoRef}
                  className="w-full max-w-md mx-auto block rounded-lg"
                  autoPlay
                  playsInline
                  muted
                  style={{ 
                    minHeight: '300px',
                    backgroundColor: '#000',
                    objectFit: 'contain'
                  }}
                />
                <canvas
                  ref={canvasRef}
                  className="hidden"
                />
                
                {/* Scanning overlay */}
                {isScanning && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="border-2 border-green-400 rounded-lg" style={{
                      width: '200px',
                      height: '200px',
                      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.3)'
                    }}>
                      <div className="w-full h-full border-2 border-dashed border-green-400 rounded-lg animate-pulse"></div>
                    </div>
                  </div>
                )}
              </div>
              
              <div className="text-center space-y-2">
                {isScanning ? (
                  <div className="flex flex-col items-center">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600 mb-2"></div>
                    <p className="text-green-600 font-medium">Scanning for QR codes...</p>
                  </div>
                ) : (
                  <p className="text-gray-600">Camera ready. Position QR code in the frame.</p>
                )}
              </div>
              
              <div className="flex justify-center space-x-2 flex-wrap gap-2">
                {!isScanning && (
                  <button
                    onClick={() => {
                      setIsScanning(true)
                      scanningRef.current = true
                      scanQRCode()
                    }}
                    className="btn-primary"
                  >
                    Start Scanning
                  </button>
                )}
                
                <button
                  onClick={simulateScan}
                  className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
                >
                  Test Scan
                </button>
                
                <button
                  onClick={stopCamera}
                  className="btn-secondary"
                >
                  Stop Camera
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Manual Input */}
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Manual Input</h3>
          <p className="text-gray-600 mb-4">
            If camera scanning doesn't work, you can manually enter the QR code data
          </p>
          
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label htmlFor="qr-input" className="block text-sm font-medium text-gray-700 mb-2">
                QR Code Data
              </label>
              <textarea
                id="qr-input"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder='{"user_id": 1, "email": "user@example.com", "roll_number": "2021001", "type": "teachers_day_validation"}'
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent h-24 resize-none text-gray-900 bg-white placeholder-gray-500"
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              disabled={!manualInput.trim()}
            >
              Process QR Code
            </button>
          </form>
        </div>

        {/* Debug Info */}
        {debugInfo && (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Debug Info</h3>
            <pre className="text-xs bg-gray-100 p-3 rounded overflow-auto max-h-40">
              {debugInfo}
            </pre>
            <button
              onClick={() => setDebugInfo('')}
              className="mt-2 text-sm text-gray-500 hover:text-gray-700"
            >
              Clear Debug Info
            </button>
          </div>
        )}

        {/* Instructions */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-blue-800">
                Scanner Instructions
              </h3>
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
