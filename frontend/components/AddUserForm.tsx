'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import axios from 'axios'
import Cookies from 'js-cookie'
import React from 'react'

interface UserForm {
  name: string
  email: string
  roll_number: string
  mobile_number: string
  food_paid: boolean
}

interface AddUserFormProps {
  onUserAdded: () => void
}

export default function AddUserForm({ onUserAdded }: AddUserFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [csvUploading, setCsvUploading] = useState(false)
  const [csvSummary, setCsvSummary] = useState<null | { summary: any, results: any[] }>(null)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<UserForm>()

  const onSubmit = async (data: UserForm) => {
    setIsLoading(true)
    try {
      await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/users/`,
        data,
        {
          headers: {
            Authorization: `Bearer ${Cookies.get('token')}`,
          },
        }
      )
      
      toast.success('User added successfully! Credentials sent via email.')
      reset()
      onUserAdded()
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to add user')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Please select a CSV file')
      return
    }
    setCsvUploading(true)
    setCsvSummary(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/users/bulk-upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${Cookies.get('token')}` },
        body: formData
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Bulk upload failed')
      }
      const data = await res.json()
      setCsvSummary(data)
      toast.success(`Bulk upload complete: ${data.summary.created} created, ${data.summary.skipped} skipped, ${data.summary.errors} errors`)
      onUserAdded()
    } catch (err: any) {
      toast.error(err.message || 'Bulk upload failed')
    } finally {
      setCsvUploading(false)
      e.target.value = ''
    }
  }

  return (
    <div className="card max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Add New User</h2>
      
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Full Name *
            </label>
            <input
              id="name"
              type="text"
              className="input-field"
              placeholder="Enter full name"
              {...register('name', {
                required: 'Name is required',
                minLength: {
                  value: 2,
                  message: 'Name must be at least 2 characters',
                },
              })}
            />
            {errors.name && (
              <p className="text-red-500 text-sm mt-1">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
              Email Address *
            </label>
            <input
              id="email"
              type="email"
              className="input-field"
              placeholder="Enter email address"
              {...register('email', {
                required: 'Email is required',
                pattern: {
                  value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                  message: 'Invalid email address',
                },
              })}
            />
            {errors.email && (
              <p className="text-red-500 text-sm mt-1">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="roll_number" className="block text-sm font-medium text-gray-700 mb-2">
              Roll Number *
            </label>
            <input
              id="roll_number"
              type="text"
              className="input-field"
              placeholder="Enter roll number"
              {...register('roll_number', {
                required: 'Roll number is required',
              })}
            />
            {errors.roll_number && (
              <p className="text-red-500 text-sm mt-1">{errors.roll_number.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="mobile_number" className="block text-sm font-medium text-gray-700 mb-2">
              Mobile Number *
            </label>
            <input
              id="mobile_number"
              type="tel"
              className="input-field"
              placeholder="Enter mobile number"
              {...register('mobile_number', {
                required: 'Mobile number is required',
                pattern: {
                  value: /^[0-9]{10}$/,
                  message: 'Mobile number must be 10 digits',
                },
              })}
            />
            {errors.mobile_number && (
              <p className="text-red-500 text-sm mt-1">{errors.mobile_number.message}</p>
            )}
          </div>
        </div>

        <div className="flex items-center">
          <input
            id="food_paid"
            type="checkbox"
            className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
            {...register('food_paid')}
          />
          <label htmlFor="food_paid" className="ml-2 block text-sm text-gray-900">
            Food payment completed
          </label>
        </div>

        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-yellow-800">
                Password Generation
              </h3>
              <div className="mt-2 text-sm text-yellow-700">
                <p>
                  The system will automatically generate a password using the first 5 digits 
                  of the mobile number + roll number. Login credentials will be sent to the 
                  user's email address along with their QR code.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t pt-4">
          <label className="text-sm font-medium text-gray-700">Bulk CSV Upload</label>
          <input type="file" accept=".csv" onChange={handleCsvUpload} disabled={csvUploading || isLoading} />
          <p className="text-xs text-gray-500">Required columns: name,email,roll_number,mobile_number,food_paid(optional). Max rows 1000.</p>
          {csvUploading && <p className="text-sm text-blue-600">Uploading...</p>}
          {csvSummary && (
            <div className="text-xs bg-gray-100 p-3 rounded max-h-48 overflow-auto">
              <p className="font-semibold mb-1">Summary:</p>
              <pre>{JSON.stringify(csvSummary.summary, null, 2)}</pre>
              <details className="mt-2">
                <summary className="cursor-pointer">Row results</summary>
                <pre>{JSON.stringify(csvSummary.results.slice(0,200), null, 2)}</pre>
              </details>
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-4">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-secondary"
            disabled={isLoading}
          >
            Reset Form
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Adding User...' : 'Add User'}
          </button>
        </div>
      </form>
    </div>
  )
}
