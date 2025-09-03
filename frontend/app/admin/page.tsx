'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'react-hot-toast'
import axios from 'axios'
import Cookies from 'js-cookie'
import AddUserForm from '@/components/AddUserForm'
import UserList from '@/components/UserList'
import QRScanner from '@/components/QRScanner'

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

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('users')
  const [users, setUsers] = useState<User[]>([])
  const [validatedUsers, setValidatedUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const token = Cookies.get('token')
    if (!token) {
      router.push('/')
      return
    }

    if (activeTab === 'users') {
      fetchUsers()
    } else if (activeTab === 'validated') {
      fetchValidatedUsers()
    }
  }, [activeTab, router])

  const axiosConfig = {
    headers: {
      Authorization: `Bearer ${Cookies.get('token')}`,
    },
  }

  const fetchUsers = async () => {
    try {
      setIsLoading(true)
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/users/`,
        axiosConfig
      )
      setUsers(response.data)
    } catch (error: any) {
      if (error.response?.status === 401) {
        router.push('/')
        return
      }
      toast.error('Failed to fetch users')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchValidatedUsers = async () => {
    try {
      setIsLoading(true)
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/validated-users/`,
        axiosConfig
      )
      setValidatedUsers(response.data)
    } catch (error: any) {
      toast.error('Failed to fetch validated users')
    } finally {
      setIsLoading(false)
    }
  }

  const handleUserAdded = () => {
    fetchUsers()
    toast.success('User added successfully!')
  }

  const handleQRValidation = async (qrData: string) => {
    try {
      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/validate-qr`,
        { qr_code: qrData },
        axiosConfig
      )
      
      toast.success(`User ${response.data.user.name} validated successfully!`)
      
      // Refresh validated users if on that tab
      if (activeTab === 'validated') {
        fetchValidatedUsers()
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'QR validation failed')
    }
  }

  const handleResetValidations = async () => {
    if (!confirm('Are you sure you want to reset all validations? This action cannot be undone.')) {
      return
    }

    try {
      await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/reset-validations`,
        {},
        axiosConfig
      )
      toast.success('All validations reset successfully!')
      fetchValidatedUsers()
    } catch (error: any) {
      toast.error('Failed to reset validations')
    }
  }

  const handleLogout = () => {
    Cookies.remove('token')
    router.push('/')
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">
                Admin Dashboard
              </h1>
            </div>
            <div className="flex items-center space-x-4">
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

      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              {[
                { id: 'users', name: 'All Users', icon: '👥' },
                { id: 'add-user', name: 'Add User', icon: '➕' },
                { id: 'scanner', name: 'QR Scanner', icon: '📱' },
                { id: 'validated', name: 'Validated Users', icon: '✅' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`${
                    activeTab === tab.id
                      ? 'border-primary-500 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center space-x-2`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.name}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>

        <div className="mt-8">
          {activeTab === 'users' && (
            <UserList users={users} isLoading={isLoading} />
          )}
          
          {activeTab === 'add-user' && (
            <AddUserForm onUserAdded={handleUserAdded} />
          )}
          
          {activeTab === 'scanner' && (
            <QRScanner onScan={handleQRValidation} />
          )}
          
          {activeTab === 'validated' && (
            <div>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-900">
                  Validated Users ({validatedUsers.length})
                </h2>
                <button
                  onClick={handleResetValidations}
                  className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg transition duration-200"
                >
                  Reset All Validations
                </button>
              </div>
              <UserList users={validatedUsers} isLoading={isLoading} showValidationStatus={true} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
