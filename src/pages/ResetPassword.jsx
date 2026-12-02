import { useState } from 'react'
import { Link } from 'react-router-dom'
import '../styles/auth.css'
import { changeAccountPassword } from '../services/auth'
import PasswordToggleIcon from '../components/PasswordToggleIcon'
import { useFeedback } from '../components/feedback-context.js'

const STEP = { EMAIL: 'email', NEW_PASSWORD: 'new_password', DONE: 'done' }

export default function ResetPassword() {
  const feedback = useFeedback()
  const [step, setStep] = useState(STEP.EMAIL)
  const [email, setEmail] = useState('')
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [loading, setLoading] = useState(false)
  const [visiblePasswords, setVisiblePasswords] = useState({
    current: false,
    newPassword: false,
    confirm: false,
  })

  function togglePassword(field) {
    setVisiblePasswords((visible) => ({ ...visible, [field]: !visible[field] }))
  }

  function getPasswordStrength(password) {
    if (!password) return null
    let score = 0
    if (password.length >= 8) score++
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++
    if (/\d/.test(password)) score++
    if (/[^A-Za-z0-9]/.test(password)) score++
    if (score <= 2) return { label: 'Weak', className: 'weak' }
    if (score === 3) return { label: 'Medium', className: 'medium' }
    return { label: 'Strong', className: 'strong' }
  }

  const passwordStrength = getPasswordStrength(form.newPassword)

  function handleEmailSubmit(e) {
    e.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      feedback.warning('Please enter your email address.')
      return
    }
    setEmail(normalizedEmail)
    setStep(STEP.NEW_PASSWORD)
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault()
    if (form.newPassword.length < 8) {
      feedback.warning('Password must be at least 8 characters.')
      return
    }
    if (!/\d/.test(form.newPassword) || !/[^A-Za-z0-9]/.test(form.newPassword)) {
      feedback.warning('Password must include a number and a special character.')
      return
    }
    if (form.newPassword !== form.confirm) {
      feedback.warning('Passwords do not match.')
      return
    }
    setLoading(true)
    feedback.loading('Updating your password…')
    try {
      await changeAccountPassword({
        email,
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      })
      setStep(STEP.DONE)
      feedback.success('Your password has been updated.')
    } catch (err) {
      feedback.error(err.message || 'Unable to update password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page">
      <div className="card">
        <div className="brand">
          <span className="brandIcon">🎓</span>
          <span className="brandName">Skwela Ta</span>
        </div>

        {step === STEP.EMAIL && (
          <>
            <h1 className="title">Change your password</h1>
            <p className="subtitle">Enter your account email to continue</p>
            <form onSubmit={handleEmailSubmit} className="form" noValidate>
              <div className="field">
                <label htmlFor="reset-email" className="label">Email address</label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="input"
                  placeholder="juan@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button type="submit" className="btn">Continue</button>
            </form>
          </>
        )}

        {step === STEP.NEW_PASSWORD && (
          <>
            <h1 className="title">Verify and change password</h1>
            <p className="subtitle">Confirm your current password for <strong>{email}</strong></p>
            <form onSubmit={handlePasswordSubmit} className="form" noValidate>
              <div className="field">
                <label htmlFor="reset-current-password" className="label">Current password</label>
                <div className="passwordInput">
                  <input
                    id="reset-current-password"
                    name="currentPassword"
                    type={visiblePasswords.current ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    className="input"
                    value={form.currentPassword}
                    onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  />
                  <button type="button" className="passwordToggle" aria-label={visiblePasswords.current ? 'Hide current password' : 'Show current password'} aria-pressed={visiblePasswords.current} onClick={() => togglePassword('current')}>
                    <PasswordToggleIcon visible={visiblePasswords.current} />
                  </button>
                </div>
              </div>
              <div className="field">
                <label htmlFor="reset-new-password" className="label">New password</label>
                <div className="passwordInput">
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    type={visiblePasswords.newPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    className="input"
                    placeholder="At least 8 characters"
                    value={form.newPassword}
                    onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))}
                  />
                  <button type="button" className="passwordToggle" aria-label={visiblePasswords.newPassword ? 'Hide new password' : 'Show new password'} aria-pressed={visiblePasswords.newPassword} onClick={() => togglePassword('newPassword')}>
                    <PasswordToggleIcon visible={visiblePasswords.newPassword} />
                  </button>
                </div>
                {passwordStrength && (
                  <div className={`passwordStrength ${passwordStrength.className}`} aria-live="polite">
                    <div className="passwordStrengthBar">
                      <span /><span /><span />
                    </div>
                    <span>{passwordStrength.label} password</span>
                  </div>
                )}
              </div>
              <div className="field">
                <label htmlFor="reset-confirm-password" className="label">Confirm new password</label>
                <div className="passwordInput">
                  <input
                    id="reset-confirm-password"
                    name="confirm"
                    type={visiblePasswords.confirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    className="input"
                    placeholder="Repeat your password"
                    value={form.confirm}
                    onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                  />
                  <button type="button" className="passwordToggle" aria-label={visiblePasswords.confirm ? 'Hide confirm password' : 'Show confirm password'} aria-pressed={visiblePasswords.confirm} onClick={() => togglePassword('confirm')}>
                    <PasswordToggleIcon visible={visiblePasswords.confirm} />
                  </button>
                </div>
              </div>
              <button type="submit" className="btn" disabled={loading}>
                {loading ? 'Saving…' : 'Save new password'}
              </button>
            </form>
          </>
        )}

        {step === STEP.DONE && (
          <div className="successBlock">
            <div className="successIcon">✓</div>
            <h1 className="title">Password updated</h1>
            <p className="subtitle">Your password has been changed successfully.</p>
            <Link to="/login" state={{ authEntry: true }} className="btn" style={{ display: 'block', textAlign: 'center', marginTop: '24px' }}>
              Back to sign in
            </Link>
          </div>
        )}

        {step !== STEP.DONE && (
          <p className="foot">
            Remembered it?{' '}
            <Link to="/login" state={{ authEntry: true }} className="link">Sign in</Link>
          </p>
        )}
      </div>
    </div>
  )
}
