
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import '../styles/auth.css'
import {
  requestPasswordReset,
  verifyPasswordResetCode,
  resetPassword,
} from '../services/auth'
import PasswordToggleIcon from '../components/PasswordToggleIcon'
import { useFeedback } from '../components/feedback-context.js'

const STEP = {
  EMAIL: 'email',
  CODE: 'code',
  NEW_PASSWORD: 'new_password',
  DONE: 'done',
}

export default function ResetPassword() {
  const feedback = useFeedback()

  const [step, setStep] = useState(STEP.EMAIL)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeExpiresAt, setCodeExpiresAt] = useState(null)
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const codeInputRefs = useRef([])

  const [form, setForm] = useState({
    newPassword: '',
    confirm: '',
  })

  const [loading, setLoading] = useState(false)

  const [visiblePasswords, setVisiblePasswords] = useState({
    newPassword: false,
    confirm: false,
  })

  useEffect(() => {
    if (step !== STEP.CODE || codeExpiresAt === null) return undefined

    const timerId = window.setInterval(() => {
      setCurrentTime(Date.now())
    }, 1000)

    return () => window.clearInterval(timerId)
  }, [step, codeExpiresAt])

  const codeSecondsRemaining = codeExpiresAt === null
    ? 0
    : Math.max(0, Math.ceil((codeExpiresAt - currentTime) / 1000))
  const codeTimerLabel = `${String(Math.floor(codeSecondsRemaining / 60)).padStart(2, '0')}:${String(codeSecondsRemaining % 60).padStart(2, '0')}`

  function togglePassword(field) {
    setVisiblePasswords((visible) => ({
      ...visible,
      [field]: !visible[field],
    }))
  }

  function getPasswordStrength(password) {
    if (!password) return null

    let score = 0

    if (password.length >= 8) score++
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++
    if (/\d/.test(password)) score++
    if (/[^A-Za-z0-9]/.test(password)) score++

    if (score <= 2) {
      return { label: 'Weak', className: 'weak' }
    }

    if (score === 3) {
      return { label: 'Medium', className: 'medium' }
    }

    return { label: 'Strong', className: 'strong' }
  }

  const passwordStrength = getPasswordStrength(form.newPassword)

  function updateCodeFromInput(index, value) {
    const digits = value.replace(/\D/g, '')
    const nextCode = code.padEnd(6, ' ').split('')

    if (!digits) {
      nextCode[index] = ' '
      setCode(nextCode.join(''))
      return
    }

    if (digits.length > 1) {
      digits.slice(0, 6 - index).split('').forEach((digit, offset) => {
        nextCode[index + offset] = digit
      })
      setCode(nextCode.join(''))
      codeInputRefs.current[Math.min(index + digits.length, 5)]?.focus()
      return
    }

    nextCode[index] = digits
    setCode(nextCode.join(''))
    if (index < 5) codeInputRefs.current[index + 1]?.focus()
  }

  function handleCodeInputKeyDown(index, event) {
    if (event.key === 'Backspace' && !/\d/.test(code[index] || '') && index > 0) {
      codeInputRefs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      codeInputRefs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault()
      codeInputRefs.current[index + 1]?.focus()
    }
  }

  // STEP 1: REQUEST VERIFICATION CODE
  async function handleEmailSubmit(e) {
    e.preventDefault()

    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      feedback.warning('Please enter your email address.')
      return
    }

    setLoading(true)
    feedback.loading('Sending your verification code...')

    try {
      await requestPasswordReset(normalizedEmail)

      setEmail(normalizedEmail)
      setCodeExpiresAt(Date.now() + 5 * 60 * 1000)
      setCurrentTime(Date.now())
      setStep(STEP.CODE)

      feedback.success(
        'Your verification code request has been processed. Check your email.'
      )
    } catch (err) {
      feedback.error(
        err.message || 'Unable to send your verification code. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  // STEP 2: VERIFY CODE
  async function handleCodeSubmit(e) {
    e.preventDefault()

    const normalizedCode = code.replace(/\D/g, '')

    if (!/^\d{6}$/.test(normalizedCode)) {
      feedback.warning('Please enter your 6-digit verification code.')
      return
    }

    setLoading(true)
    feedback.loading('Verifying your code...')

    try {
      await verifyPasswordResetCode(email, normalizedCode)

      setCode(normalizedCode)
      setStep(STEP.NEW_PASSWORD)

      feedback.success('Your verification code is valid.')
    } catch (err) {
      feedback.error(
        err.message || 'Invalid or expired verification code. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  // STEP 3: RESET PASSWORD
  async function handlePasswordSubmit(e) {
    e.preventDefault()

    if (!/^\d{6}$/.test(code.replace(/\D/g, ''))) {
      feedback.error('Your verification code is invalid.')
      setStep(STEP.CODE)
      return
    }

    if (form.newPassword.length < 8) {
      feedback.warning('Password must be at least 8 characters.')
      return
    }

    if (
      !/\d/.test(form.newPassword) ||
      !/[^A-Za-z0-9]/.test(form.newPassword)
    ) {
      feedback.warning(
        'Password must include a number and a special character.'
      )
      return
    }

    if (form.newPassword !== form.confirm) {
      feedback.warning('Passwords do not match.')
      return
    }

    setLoading(true)
    feedback.loading('Updating your password...')

    try {
      await resetPassword(
        email,
        code,
        form.newPassword
      )

      setStep(STEP.DONE)

      feedback.success('Your password has been reset successfully.')
    } catch (err) {
      feedback.error(
        err.message || 'Unable to reset your password. Your code may have expired.'
      )

      if (
        err.message?.toLowerCase().includes('expired') ||
        err.message?.toLowerCase().includes('invalid')
      ) {
        setStep(STEP.CODE)
      }
    } finally {
      setLoading(false)
    }
  }

  // RESEND VERIFICATION CODE
  async function handleResendCode() {
    if (loading) return

    setLoading(true)
    feedback.loading('Requesting another verification code...')

    try {
      await requestPasswordReset(email)

      setCode('')
      setCodeExpiresAt(Date.now() + 5 * 60 * 1000)
      setCurrentTime(Date.now())

      feedback.success(
        'Your request has been processed. Check your email for the code.'
      )
    } catch (err) {
      feedback.error(
        err.message || 'Unable to resend the verification code. Please try again later.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page auth-blue">
      <div className="card">

        <div className="brand">
          <span className="brandIcon">🎓</span>
          <span className="brandName">Skwela Ta</span>
        </div>

        {/* STEP 1: EMAIL */}
        {step === STEP.EMAIL && (
          <>
            <h1 className="title">Forgot your password?</h1>

            <p className="subtitle">
              Enter your registered email address. We'll send you a
              6-digit verification code to reset your password.
            </p>

            <form
              onSubmit={handleEmailSubmit}
              className="form"
              noValidate
            >
              <div className="field">
                <label htmlFor="reset-email" className="label">
                  Email address
                </label>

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

              <button
                type="submit"
                className="btn"
                disabled={loading}
              >
                {loading ? 'Sending...' : 'Send verification code'}
              </button>
            </form>
          </>
        )}

        {/* STEP 2: VERIFICATION CODE */}
        {step === STEP.CODE && (
          <>
            <h1 className="title">Verify your email</h1>

            <p className="subtitle">
              Enter the 6-digit verification code sent to
              {' '}<strong>{email}</strong>.
            </p>

            <form
              onSubmit={handleCodeSubmit}
              className="form"
              noValidate
            >
              <div className="field">
                <label htmlFor="reset-code" id="reset-code-label" className="label">
                  Verification code
                </label>

                <div
                  className="verification-code-inputs"
                  role="group"
                  aria-labelledby="reset-code-label"
                >
                  {Array.from({ length: 6 }, (_, index) => (
                    <input
                      key={index}
                      ref={(element) => { codeInputRefs.current[index] = element }}
                      id={index === 0 ? 'reset-code' : `reset-code-${index + 1}`}
                      name={index === 0 ? 'code' : undefined}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      maxLength={index === 0 ? 6 : 1}
                      required
                      className="input verification-code-digit"
                      aria-label={`Digit ${index + 1} of 6`}
                      value={/\d/.test(code[index] || '') ? code[index] : ''}
                      onChange={(event) => updateCodeFromInput(index, event.target.value)}
                      onKeyDown={(event) => handleCodeInputKeyDown(index, event)}
                      onPaste={(event) => {
                        event.preventDefault()
                        updateCodeFromInput(index, event.clipboardData.getData('text'))
                      }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="btn"
                disabled={loading || code.replace(/\D/g, '').length !== 6}
              >
                {loading ? 'Verifying...' : 'Verify code'}
              </button>

              <p className="verification-code-timer" aria-live="off">
                {codeSecondsRemaining > 0
                  ? `Code expires in ${codeTimerLabel}`
                  : 'Code expired. Request a new code.'}
              </p>

              <button
                type="button"
                className="btn"
                disabled={loading}
                onClick={handleResendCode}
                style={{ marginTop: '12px' }}
              >
                Resend verification code
              </button>

              <button
                type="button"
                className="link"
                disabled={loading}
                onClick={() => {
                  setCode('')
                  setStep(STEP.EMAIL)
                }}
                style={{
                  display: 'block',
                  margin: '16px auto 0',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Change email address
              </button>
            </form>
          </>
        )}

        {/* STEP 3: NEW PASSWORD */}
        {step === STEP.NEW_PASSWORD && (
          <>
            <h1 className="title">Create a new password</h1>

            <p className="subtitle">
              Enter a new password for <strong>{email}</strong>.
            </p>

            <form
              onSubmit={handlePasswordSubmit}
              className="form"
              noValidate
            >
              <div className="field">
                <label
                  htmlFor="reset-new-password"
                  className="label"
                >
                  New password
                </label>

                <div className="passwordInput">
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    type={
                      visiblePasswords.newPassword
                        ? 'text'
                        : 'password'
                    }
                    autoComplete="new-password"
                    required
                    className="input"
                    placeholder="At least 8 characters"
                    value={form.newPassword}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        newPassword: e.target.value,
                      }))
                    }
                  />

                  <button
                    type="button"
                    className="passwordToggle"
                    aria-label={
                      visiblePasswords.newPassword
                        ? 'Hide new password'
                        : 'Show new password'
                    }
                    aria-pressed={visiblePasswords.newPassword}
                    onClick={() => togglePassword('newPassword')}
                  >
                    <PasswordToggleIcon
                      visible={visiblePasswords.newPassword}
                    />
                  </button>
                </div>

                {passwordStrength && (
                  <div
                    className={`passwordStrength ${passwordStrength.className}`}
                    aria-live="polite"
                  >
                    <div className="passwordStrengthBar">
                      <span />
                      <span />
                      <span />
                    </div>

                    <span>
                      {passwordStrength.label} password
                    </span>
                  </div>
                )}
              </div>

              <div className="field">
                <label
                  htmlFor="reset-confirm-password"
                  className="label"
                >
                  Confirm new password
                </label>

                <div className="passwordInput">
                  <input
                    id="reset-confirm-password"
                    name="confirm"
                    type={
                      visiblePasswords.confirm
                        ? 'text'
                        : 'password'
                    }
                    autoComplete="new-password"
                    required
                    className="input"
                    placeholder="Repeat your password"
                    value={form.confirm}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        confirm: e.target.value,
                      }))
                    }
                  />

                  <button
                    type="button"
                    className="passwordToggle"
                    aria-label={
                      visiblePasswords.confirm
                        ? 'Hide confirm password'
                        : 'Show confirm password'
                    }
                    aria-pressed={visiblePasswords.confirm}
                    onClick={() => togglePassword('confirm')}
                  >
                    <PasswordToggleIcon
                      visible={visiblePasswords.confirm}
                    />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn"
                disabled={loading}
              >
                {loading ? 'Updating...' : 'Reset password'}
              </button>

              <button
                type="button"
                className="link"
                disabled={loading}
                onClick={() => setStep(STEP.CODE)}
                style={{
                  display: 'block',
                  margin: '16px auto 0',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Back to verification code
              </button>
            </form>
          </>
        )}

        {/* STEP 4: SUCCESS */}
        {step === STEP.DONE && (
          <div className="successBlock">
            <div className="successIcon">✓</div>

            <h1 className="title">Password reset successful</h1>

            <p className="subtitle">
              Your password has been updated. You can now sign in
              using your new password.
            </p>

            <Link
              to="/login"
              state={{ authEntry: true }}
              className="btn"
              style={{
                display: 'block',
                textAlign: 'center',
                marginTop: '24px',
              }}
            >
              Back to sign in
            </Link>
          </div>
        )}

        {step !== STEP.DONE && (
          <p className="foot">
            Remembered your password?{' '}
            <Link
              to="/login"
              state={{ authEntry: true }}
              className="link"
            >
              Sign in
            </Link>
          </p>
        )}

      </div>
    </div>
  )
}
