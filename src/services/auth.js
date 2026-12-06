
import { apiRequest, clearUserProfileCache } from './api'

const SESSION_KEY = 'skwela_user'
const TOKEN_KEY = 'skwela_token'

function normalizeEmail(email) {
  return typeof email === 'string'
    ? email.trim().toLowerCase()
    : ''
}

export async function registerAccount({ name, email, password }) {
  const normalizedEmail = normalizeEmail(email)

  if (!name?.trim()) {
    throw new Error('Enter your full name.')
  }

  if (!normalizedEmail) {
    throw new Error('Enter a valid email address.')
  }

  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.')
  }

  const data = await apiRequest('/api/Auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: name.trim(),
      email: normalizedEmail,
      password,
    }),
  })

  return data.user
}

export async function loginAccount(email, password) {
  clearUserProfileCache()

  const data = await apiRequest('/api/Auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizeEmail(email),
      password,
    }),
  })

  localStorage.setItem(TOKEN_KEY, data.token)
  localStorage.setItem(SESSION_KEY, JSON.stringify(data.user))

  return data.user
}

// REQUEST PASSWORD RESET CODE
export async function requestPasswordReset(email) {
  const normalizedEmail = normalizeEmail(email)

  if (!normalizedEmail) {
    throw new Error('Enter your email address.')
  }

  return await apiRequest('/api/Auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedEmail,
    }),
  })
}

// VERIFY PASSWORD RESET CODE
export async function verifyPasswordResetCode(email, code) {
  const normalizedEmail = normalizeEmail(email)
  const normalizedCode = String(code || '').trim()

  if (!normalizedEmail) {
    throw new Error('Email address is required.')
  }

  if (!/^\d{6}$/.test(normalizedCode)) {
    throw new Error('Enter the valid 6-digit verification code.')
  }

  return await apiRequest('/api/Auth/verify-reset-code', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedEmail,
      code: normalizedCode,
    }),
  })
}

// RESET PASSWORD USING VERIFICATION CODE
export async function resetPassword(email, code, newPassword) {
  const normalizedEmail = normalizeEmail(email)
  const normalizedCode = String(code || '').trim()

  if (!normalizedEmail) {
    throw new Error('Email address is required.')
  }

  if (!/^\d{6}$/.test(normalizedCode)) {
    throw new Error('Enter the valid 6-digit verification code.')
  }

  if (!newPassword || newPassword.length < 8) {
    throw new Error('Password must be at least 8 characters.')
  }

  return await apiRequest('/api/Auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedEmail,
      code: normalizedCode,
      newPassword,
    }),
  })
}

export function getCurrentUser() {
  const savedUser = localStorage.getItem(SESSION_KEY)

  if (!savedUser) return null

  try {
    return JSON.parse(savedUser)
  } catch {
    localStorage.removeItem(SESSION_KEY)
    return null
  }
}

export function logoutAccount() {
  clearUserProfileCache()
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

export function beginLogoutTransition() {
  clearUserProfileCache()
  sessionStorage.setItem('skwela_logout_transition', 'true')
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem('skwela_guest_session')
  window.location.replace('/setup')
}

export async function changeAccountPassword() {
  throw new Error('Password changing is not yet connected to the backend.')
}
