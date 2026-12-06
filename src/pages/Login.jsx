import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import '../styles/auth.css'
import { loginAccount } from '../services/auth'
import PasswordToggleIcon from '../components/PasswordToggleIcon'
import { useFeedback } from '../components/feedback-context.js'

export default function Login() {
  const navigate = useNavigate()
  const feedback = useFeedback()
  const [form, setForm] = useState({ email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function handleChange(e) {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()

    const emailMissing = !form.email.trim()
    const passwordMissing = !form.password.trim()
    if (emailMissing || passwordMissing) {
      feedback.warning(
        emailMissing && passwordMissing
          ? 'Please enter your email and password to continue.'
          : emailMissing
            ? 'Please enter your email address.'
            : 'Please enter your password.'
      )
      return
    }

    setLoading(true)
    feedback.loading('Signing you in securely…')
    try {
      await loginAccount(form.email, form.password)
      feedback.success('You are signed in.')
      navigate('/homepage', { replace: true })
    } catch (err) {
      feedback.error(err.message || 'Unable to sign in.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page auth-blue">
      <div className="card">
        <div className="brand">
          <button
            type="button"
            className="auth-back"
            aria-label="Go back"
            onClick={() => navigate(-1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 12H5m0 0 7-7m-7 7 7 7" />
            </svg>
          </button>
          <span className="brandIcon">🎓</span>
          <span className="brandName">Skwela Ta</span>
        </div>
        <h1 className="title">Welcome back</h1>
        <p className="subtitle">Sign in to continue learning</p>

        <form onSubmit={handleSubmit} className="form" noValidate>
          <div className="field">
            <label htmlFor="login-email" className="label">Email address</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="input"
              placeholder="juan@example.com"
              value={form.email}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="login-password" className="label">
              Password
              <Link to="/reset-password" className="labelLink">Forgot password?</Link>
            </label>
            <div className="passwordInput">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                className="input"
                placeholder="Your password"
                value={form.password}
                onChange={handleChange}
              />
              <button
                type="button"
                className="passwordToggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                <PasswordToggleIcon visible={showPassword} />
              </button>
            </div>
          </div>

          <button type="submit" className="btn" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="foot">
          Don't have an account?{' '}
          <Link to="/signup" state={{ authEntry: true }} className="link">Sign Up</Link>
        </p>
      </div>
    </div>
  )
}