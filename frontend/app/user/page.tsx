'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'react-hot-toast'
import axios from 'axios'
import Cookies from 'js-cookie'
import QRCode from 'qrcode'

interface User {
  id: number
  name: string
  email: string
  roll_number: string
  mobile_number: string
  food_paid: boolean
  is_validated: boolean
  created_at: string
  validated_at: string | null
}

export default function UserDashboard() {
  const [user, setUser] = useState<User | null>(null)
  const [qrCodeImage, setQrCodeImage] = useState<string>('')
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const token = Cookies.get('token')
    if (!token) {
      router.push('/')
      return
    }

    fetchUserProfile()
    fetchQRCode()
  }, [router])

  const axiosConfig = {
    headers: {
      Authorization: `Bearer ${Cookies.get('token')}`,
    },
  }

  const fetchUserProfile = async () => {
    try {
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/user/profile`,
        axiosConfig
      )
      setUser(response.data)
    } catch (error: any) {
      if (error.response?.status === 401) {
        router.push('/')
        return
      }
      toast.error('Failed to fetch profile')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchQRCode = async () => {
    try {
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/user/qr-code`,
        axiosConfig
      )
      
      // Generate QR code image from the data
      const qrImageUrl = await QRCode.toDataURL(response.data.qr_code)
      setQrCodeImage(qrImageUrl)
    } catch (error: any) {
      console.error('Failed to fetch QR code:', error)
    }
  }

  const handleLogout = () => {
    Cookies.remove('token')
    router.push('/')
  }

  const downloadQRCode = () => {
    if (qrCodeImage) {
      const link = document.createElement('a')
      link.download = `qr-code-${user?.name?.replace(' ', '_') || 'user'}.png`
      link.href = qrCodeImage
      link.click()
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your profile...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600">Failed to load profile</p>
          <button onClick={() => router.push('/')} className="mt-4 btn-primary">
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">
                Welcome, {user.name}
              </h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">
                {user.is_validated ? '✅ Validated' : '⏳ Not Validated'}
              </span>
              <button
                onClick={handleLogout}
                className="btn-secondary"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Profile Information */}
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">
              Profile Information
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Name</label>
                <p className="mt-1 text-sm text-gray-900">{user.name}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Email</label>
                <p className="mt-1 text-sm text-gray-900">{user.email}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Roll Number</label>
                <p className="mt-1 text-sm text-gray-900">{user.roll_number}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Mobile Number</label>
                <p className="mt-1 text-sm text-gray-900">{user.mobile_number}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Food Payment Status</label>
                <p className="mt-1 text-sm">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                    user.food_paid 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {user.food_paid ? 'Paid' : 'Not Paid'}
                  </span>
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Validation Status</label>
                <p className="mt-1 text-sm">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                    user.is_validated 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {user.is_validated ? 'Validated' : 'Pending Validation'}
                  </span>
                </p>
              </div>
              {user.validated_at && (
                <div>
                  <label className="block text-sm font-medium text-gray-700">Validated At</label>
                  <p className="mt-1 text-sm text-gray-900">
                    {new Date(user.validated_at).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* QR Code */}
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">
              Your QR Code
            </h2>
            <div className="text-center">
              {qrCodeImage ? (
                <>
                  <div className="mb-4">
                    <img 
                      src={qrCodeImage} 
                      alt="Your QR Code" 
                      className="mx-auto border rounded-lg shadow-sm"
                      style={{ maxWidth: '200px' }}
                    />
                  </div>
                  <p className="text-sm text-gray-600 mb-4">
                    Show this QR code to the admin for event validation
                  </p>
                  <button
                    onClick={downloadQRCode}
                    className="btn-primary"
                  >
                    Download QR Code
                  </button>
                </>
              ) : (
                <div className="text-gray-500">
                  <p>QR Code not available</p>
                  <p className="text-sm">Please contact admin</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Instructions */}
        <div className="mt-8 card">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Instructions
          </h2>
          <div className="space-y-3 text-sm text-gray-700">
            <p>• Keep your QR code ready for event validation</p>
            <p>• You can download the QR code to your device for offline access</p>
            <p>• Present your QR code to the admin at the event venue</p>
            <p>• Once validated, you cannot be validated again for the same event</p>
            <p>• If you face any issues, please contact the event organizers</p>
          </div>
        </div>
      </div>
    </div>
  )
}
