
import { apiRequest } from './api'

const SESSION_KEY = 'skwela_user'
const TOKEN_KEY = 'skwela_token'

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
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
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

export function beginLogoutTransition() {
  sessionStorage.setItem("skwela_logout_transition", "true")
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem("skwela_guest_session")
  window.location.replace("/setup")
}

export async function changeAccountPassword() {
  throw new Error('Password changing is not yet connected to the backend.')
}
