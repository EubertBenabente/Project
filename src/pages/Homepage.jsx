
import { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useFeedback } from '../components/feedback-context.js'
import PageTransition from '../components/PageTransition.jsx'
import { API_BASE_URL, getUserProfile } from '../services/api.js'
import startImage from '../assets/start-transparent.png'
import owlLogo from '../assets/owl-logo.png'
import '../styles/Home.css'
import Navbar, { ScheduleIcon } from '../components/navbar'
import ClassReminderNotification from '../components/ClassReminderNotification'
import { SCHEDULE_STORAGE_KEY } from '../services/schedule'
import { beginLogoutTransition } from '../services/auth'
import TasksEvents, { AddItemModal } from './TasksEvents'
import Study from './Study'
import GwaCalculato from './GwaCalculato'
import Schedule from './Schedule'



const VERSES = [
  {
    text: '"Commit to the Lord whatever you do, and He will establish your plans."',
    ref: '– Proverbs 16:3',
  },
  {
    text: '"I can do all things through Christ who strengthens me."',
    ref: '– Philippians 4:13',
  },
  {
    text: '"Study to show yourself approved unto God."',
    ref: '– 2 Timothy 2:15',
  },
  {
    text: '"The beginning of wisdom is this: Get wisdom."',
    ref: '– Proverbs 4:7',
  },
]

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function today() {
  const d = new Date()

  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

const PAGE_TITLES = {
  home: 'Dashboard',
  tasks: 'Tasks & Events',
  schedule: 'Schedule',
  study: 'Note Generator',
  gwa: 'GWA Calculator',
}

function SettingsGearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M19.14 12.94a7.49 7.49 0 0 0 .06-.94 7.49 7.49 0 0 0-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.28 7.28 0 0 0-1.63-.94l-.36-2.54A.48.48 0 0 0 13.88 2h-3.76a.48.48 0 0 0-.49.41l-.36 2.54a7.28 7.28 0 0 0-1.63.94l-2.39-.96a.48.48 0 0 0-.61.22L2.72 8.47a.48.48 0 0 0 .12.64l2.03 1.58a6.9 6.9 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96a7.28 7.28 0 0 0 1.63.94l.36 2.54a.48.48 0 0 0 .49.41h3.76a.48.48 0 0 0 .49-.41l.36-2.54a7.28 7.28 0 0 0 1.63-.94l2.39.96a.48.48 0 0 0 .61-.22l1.92-3.32a.48.48 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  )
}

/* ============================================================
   Account and guest storage helpers
   ============================================================ */

function getUserStorageKey(userId, key) {
  if (
    userId === null ||
    userId === undefined ||
    userId === ''
  ) {
    throw new Error('User account has not been identified.')
  }

  return `skwela_${String(userId)}_${key}`
}

function getOrCreateGuestId() {
  let guestId = localStorage.getItem('skwela_guest_id')

  if (!guestId) {
    const uniqueId =
      window.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`

    guestId = `guest-${uniqueId}`

    localStorage.setItem('skwela_guest_id', guestId)
  }

  return guestId
}

function getTaskItemsStorageKey(userId) {
  const id = String(userId)
  const storageId = id.startsWith('guest-') ? id : `user_${id}`

  return `skwela_${storageId}_te_items`
}

function readTaskItems(userId) {
  try {
    const taskStorageKey = getTaskItemsStorageKey(userId)
    const legacyStorageKey = getUserStorageKey(userId, 'te_items')
    const savedTasks = localStorage.getItem(taskStorageKey)
    const legacyTasks = localStorage.getItem(legacyStorageKey)
    const saved = JSON.parse(savedTasks ?? legacyTasks ?? '[]')

    if (
      savedTasks === null &&
      legacyTasks !== null &&
      Array.isArray(saved)
    ) {
      localStorage.setItem(taskStorageKey, JSON.stringify(saved))
    }

    return Array.isArray(saved) ? saved : []
  } catch (error) {
    console.error('Could not read task items.', error)
    return []
  }
}

function readScheduleClasses(userId) {
  try {
    const storageKey = getUserStorageKey(
      userId,
      SCHEDULE_STORAGE_KEY
    )

    const saved = JSON.parse(
      localStorage.getItem(storageKey) || 'null'
    )

    return Array.isArray(saved) ? saved : []
  } catch (error) {
    console.error('Could not read the saved schedule.', error)
    return []
  }
}

function isValidScheduleClass(item) {
  return (
    item &&
    Number.isInteger(item.day) &&
    item.day >= 0 &&
    item.day < 7 &&
    typeof item.name === 'string' &&
    /^\d{2}:\d{2}$/.test(item.start) &&
    /^\d{2}:\d{2}$/.test(item.end) &&
    item.end > item.start
  )
}

function scheduleTimeInMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number)

  return hours * 60 + minutes
}

function formatScheduleTime(time) {
  const [hours, minutes] = time.split(':').map(Number)

  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

function getUpcomingSchedule(classes, now) {
  const todayIndex = (now.getDay() + 6) % 7

  return classes
    .filter(isValidScheduleClass)
    .map(item => {
      const startMinutes = scheduleTimeInMinutes(item.start)
      const endMinutes = scheduleTimeInMinutes(item.end)
      const daysAhead = (item.day - todayIndex + 7) % 7

      const startsAt = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + daysAhead,
        Math.floor(startMinutes / 60),
        startMinutes % 60
      )

      const endsAt = new Date(
        startsAt.getTime() +
          (endMinutes - startMinutes) * 60_000
      )

      if (endsAt <= now) {
        startsAt.setDate(startsAt.getDate() + 7)
        endsAt.setDate(endsAt.getDate() + 7)
      }

      return {
        ...item,
        startsAt,
        endsAt,
      }
    })
    .sort((first, second) => first.startsAt - second.startsAt)
}


function AccountLoadingSkeleton() {
  return (
    <div
      className="home-page account-loading-page skwela-skeleton"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading your Skwela dashboard"
    >
      <style>{`
        .account-loading-page {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 245px minmax(0, 1fr);
          grid-template-rows: 82px minmax(0, 1fr);
          background: var(--home-bg, #f6f7fb);
          color: var(--text-color, #25283a);
        }
        .account-skeleton {
          position: relative;
          overflow: hidden;
          display: block;
          border-radius: 10px;
          background: var(--skwela-skeleton-base);
        }
        .account-skeleton-sidebar {
          grid-column: 1;
          grid-row: 1 / 3;
          padding: 28px 20px;
          border-right: 1px solid rgba(130,140,160,.13);
          background: var(--skwela-skeleton-surface);
        }
        .account-skeleton-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 48px;
        }
        .account-skeleton-nav {
          display: grid;
          gap: 17px;
          margin-top: 35px;
        }
        .account-skeleton-nav-item {
          display: flex;
          align-items: center;
          gap: 13px;
        }
        .account-skeleton-topbar {
          grid-column: 2;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          padding: 18px 32px;
          border-bottom: 1px solid rgba(130,140,160,.13);
          background: var(--skwela-skeleton-surface);
        }
        .account-skeleton-main {
          grid-column: 2;
          padding: 28px 32px 40px;
          min-width: 0;
        }
        .account-skeleton-hero {
          min-height: 170px;
          display: flex;
          align-items: center;
          gap: 20px;
          padding: 26px;
          border-radius: 20px;
          background: var(--card-bg, rgba(255,255,255,.72));
          border: 1px solid var(--skwela-skeleton-border);
        }
        .account-skeleton-content {
          display: grid;
          grid-template-columns: minmax(0, 1.5fr) minmax(250px, .9fr);
          gap: 22px;
          margin-top: 24px;
        }
        .account-skeleton-column {
          display: grid;
          align-content: start;
          gap: 18px;
          min-width: 0;
        }
        .account-skeleton-card {
          padding: 20px;
          min-height: 130px;
          border-radius: 17px;
          background: var(--skwela-skeleton-surface);
          border: 1px solid var(--skwela-skeleton-border);
        }
        .account-skeleton-line { height: 12px; margin-bottom: 12px; }
        .account-skeleton-short { width: 34%; }
        .account-skeleton-medium { width: 58%; }
        .account-skeleton-long { width: 82%; }
        .account-skeleton-circle { width: 46px; height: 46px; border-radius: 50%; flex: 0 0 auto; }
        .account-skeleton-avatar { width: 42px; height: 42px; border-radius: 50%; }
        .account-skeleton-stat-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-top: 20px;
        }
        .account-skeleton-stat { height: 76px; border-radius: 12px; }
        @media (max-width: 900px) {
          .account-loading-page { grid-template-columns: 1fr; grid-template-rows: 70px 1fr; }
          .account-skeleton-sidebar { display: none; }
          .account-skeleton-topbar, .account-skeleton-main { grid-column: 1; }
          .account-skeleton-topbar { padding: 14px 20px; }
          .account-skeleton-main { padding: 20px; }
          .account-skeleton-content { grid-template-columns: 1fr; }
          .account-skeleton-hero { min-height: 145px; }
        }
        @media (max-width: 520px) {
          .account-skeleton-main { padding: 14px 14px 28px; }
          .account-skeleton-hero { padding: 18px; gap: 12px; }
          .account-skeleton-topbar { padding: 12px 16px; }
          .account-skeleton-card { padding: 16px; }
        }
      `}</style>

      <aside className="account-skeleton-sidebar">
        <div className="account-skeleton-brand">
          <span className="account-skeleton account-skeleton-circle" />
          <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
        </div>
        <div className="account-skeleton-nav">
          {[1, 2, 3, 4, 5].map(item => (
            <div className="account-skeleton-nav-item" key={item}>
              <span className="account-skeleton account-skeleton-avatar" />
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
            </div>
          ))}
        </div>
        <div style={{ marginTop: 70 }} className="account-skeleton-nav-item">
          <span className="account-skeleton account-skeleton-avatar" />
          <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
        </div>
      </aside>

      <header className="account-skeleton-topbar">
        <div style={{ flex: 1 }}>
          <span className="account-skeleton account-skeleton-line account-skeleton-short" />
          <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
        </div>
        <span className="account-skeleton account-skeleton-avatar" />
      </header>

      <main className="account-skeleton-main">
        <section className="account-skeleton-hero">
          <span className="account-skeleton account-skeleton-circle" style={{ width: 76, height: 76 }} />
          <div style={{ flex: 1 }}>
            <span className="account-skeleton account-skeleton-line account-skeleton-short" />
            <span className="account-skeleton account-skeleton-line account-skeleton-long" />
            <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
          </div>
        </section>

        <div className="account-skeleton-content">
          <div className="account-skeleton-column">
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-short" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
            </section>
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
            </section>
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
            </section>
          </div>
          <div className="account-skeleton-column">
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
              <div className="account-skeleton-stat-grid">
                {[1, 2, 3, 4].map(item => (
                  <span className="account-skeleton account-skeleton-stat" key={item} />
                ))}
              </div>
            </section>
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
            </section>
            <section className="account-skeleton-card">
              <span className="account-skeleton account-skeleton-line account-skeleton-medium" />
              <span className="account-skeleton account-skeleton-line account-skeleton-long" />
              <span className="account-skeleton account-skeleton-line account-skeleton-short" />
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

/* ============================================================
   Homepage
   ============================================================ */

export default function Homepage({ onStartupReady }) {
  const navigate = useNavigate()
  const location = useLocation()
  const feedback = useFeedback()
  const isHomepageRoute = location.pathname === '/homepage'

  const [userId, setUserId] = useState(null)
  const [user, setUser] = useState(null)
  const [setup, setSetup] = useState(null)

  const [accountLoading, setAccountLoading] = useState(true)
  const [accountError, setAccountError] = useState('')

  const [streak, setStreak] = useState(0)
  const [attendanceEnabled, setAttendanceEnabled] = useState(true)

  const [tasks, setTasks] = useState([])
  const [scheduleClasses, setScheduleClasses] = useState([])
  const [scheduleTime, setScheduleTime] = useState(() => new Date())

  const isGuest =
    typeof userId === 'string' &&
    userId.startsWith('guest-')

  /* Load account or guest before loading dashboard data */

  useEffect(() => {
    let cancelled = false

    async function loadGuestAccount() {
      const guestSetup = JSON.parse(
        localStorage.getItem('skwela_setup_guest') || '{}'
      )

      if (guestSetup.setupComplete !== true) {
        throw new Error('Please complete your setup first.')
      }

      if (cancelled) return

      const guestId = getOrCreateGuestId()

      setUserId(guestId)

      setUser({
        id: guestId,
        fullName: guestSetup.name || 'Guest',
        name: guestSetup.name || 'Guest',
        isGuest: true,
      })

      setSetup(guestSetup)

      setTasks(readTaskItems(guestId))
      setScheduleClasses(readScheduleClasses(guestId))

      const savedStreak = localStorage.getItem(
        getUserStorageKey(guestId, 'streak')
      )

      setStreak(Number(savedStreak || 0))

      const attendanceKey = getUserStorageKey(
        guestId,
        'attendance_streak_enabled'
      )

      setAttendanceEnabled(
        localStorage.getItem(attendanceKey) !== 'false'
      )

      setScheduleTime(new Date())
    }

    async function loadAccount() {
      try {
        const token = localStorage.getItem('skwela_token')
        const guestSession =
          localStorage.getItem('skwela_guest_session') === 'true'

        if (!token && guestSession) {
          await loadGuestAccount()
          return
        }

        if (!token) {
          throw new Error('Please complete setup or sign in.')
        }

        const result = await getUserProfile()

        if (
          !result.success ||
          !result.user ||
          result.user.id === null ||
          result.user.id === undefined
        ) {
          throw new Error(
            result.message || 'Could not verify your account.'
          )
        }

        if (cancelled) return

        const authenticatedUser = result.user
        const authenticatedUserId = String(authenticatedUser.id)

        setUserId(authenticatedUserId)
        setUser(authenticatedUser)

        localStorage.setItem(
          'skwela_user',
          JSON.stringify(authenticatedUser)
        )

        localStorage.removeItem('skwela_guest_session')

        let savedSetup = null

        try {
          const setupKey = getUserStorageKey(
            authenticatedUserId,
            'setup'
          )

          savedSetup = JSON.parse(
            localStorage.getItem(setupKey) || 'null'
          )
        } catch (error) {
          console.error('Could not read account settings.', error)
        }

        setSetup(savedSetup)

        setTasks(
          readTaskItems(authenticatedUserId)
        )

        setScheduleClasses(
          readScheduleClasses(authenticatedUserId)
        )

        const savedStreak = localStorage.getItem(
          getUserStorageKey(authenticatedUserId, 'streak')
        )

        setStreak(Number(savedStreak || 0))

        const attendanceKey = getUserStorageKey(
          authenticatedUserId,
          'attendance_streak_enabled'
        )

        setAttendanceEnabled(
          localStorage.getItem(attendanceKey) !== 'false'
        )

        setScheduleTime(new Date())

      } catch (error) {
        console.error('Account loading error:', error)

        if (!cancelled) {
          setAccountError(
            error.message || 'Could not load your account.'
          )
        }
      } finally {
        if (!cancelled) {
          setAccountLoading(false)
        }
      }
    }

    loadAccount()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!accountLoading) {
      onStartupReady?.();
    }
  }, [accountLoading, onStartupReady])

  const displayName =
    user?.fullName?.trim() ||
    setup?.name?.trim() ||
    user?.name?.trim() ||
    'User'

  const initials = displayName
    .split(' ')
    .map(word => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const verse = VERSES[new Date().getDay() % VERSES.length]

  function saveTasks(next) {
    if (!userId) {
      feedback.error(
        'Your account is still loading. Please try again.'
      )

      return false
    }

    try {
      const storageKey = getTaskItemsStorageKey(userId)

      localStorage.setItem(
        storageKey,
        JSON.stringify(next)
      )

      setTasks(next)

      return true
    } catch (error) {
      feedback.error(
        error.message || 'Could not save your task.'
      )

      return false
    }
  }

  function toggleTask(id) {
    const task = tasks.find(item => item.id === id)

    if (!task) return

    const next = tasks.map(item =>
      item.id === id
        ? {
            ...item,
            done: !item.done,
            completedAt: !item.done
              ? new Date().toISOString()
              : undefined,
          }
        : item
    )

    if (saveTasks(next)) {
      feedback.success(
        task.done
          ? 'Task moved back to pending.'
          : 'Task marked complete.'
      )
    }
  }

  function deleteTask(id) {
    const task = tasks.find(item => item.id === id)

    if (!task) return

    feedback
      .confirm({
        title: 'Delete this task?',
        message: `"${task.name}" will be removed from your task list.`,
        confirmLabel: 'Delete task',
        danger: true,
      })
      .then(confirmed => {
        if (
          confirmed &&
          saveTasks(tasks.filter(item => item.id !== id))
        ) {
          feedback.success('The task has been deleted.')
        }
      })
  }

  /* Refresh schedule */

  useEffect(() => {
    if (!userId) return undefined

    function refreshSchedule() {
      setScheduleClasses(readScheduleClasses(userId))
      setScheduleTime(new Date())
    }

    const clock = window.setInterval(
      () => setScheduleTime(new Date()),
      30_000
    )

    window.addEventListener('focus', refreshSchedule)
    window.addEventListener('storage', refreshSchedule)

    return () => {
      window.clearInterval(clock)
      window.removeEventListener('focus', refreshSchedule)
      window.removeEventListener('storage', refreshSchedule)
    }
  }, [userId])

  /* Modals and quick actions */

  const [addItemModalOpen, setAddItemModalOpen] = useState(false)
  const [quickActionsOpen, setQuickActionsOpen] = useState(false)

  const [scheduleImportOpen, setScheduleImportOpen] = useState(false)
  const [scheduleImportError, setScheduleImportError] = useState('')
  const [scheduleImportLoading, setScheduleImportLoading] = useState(false)
  const [schedulePreview, setSchedulePreview] = useState([])

  const scheduleFileRef = useRef(null)

  function addHomeItem(item) {
    if (saveTasks([...tasks, item])) {
      setAddItemModalOpen(false)
      feedback.success('Your task has been added.')
    }
  }

  /* Gemini AI schedule upload */

  async function handleScheduleUpload(event) {
    const file = event.target.files?.[0]

    event.target.value = ''

    if (!file) return

    if (isGuest) {
      const message =
        'AI schedule import requires a registered account. You can still add your classes manually.'

      setScheduleImportError(message)
      feedback.info(message)
      return
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ]

    if (!allowedTypes.includes(file.type)) {
      setScheduleImportError(
        'Please upload a JPG, PNG, WEBP, or PDF file.'
      )

      feedback.warning(
        'Please upload a JPG, PNG, WEBP, or PDF file.'
      )

      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setScheduleImportError(
        'File size must not exceed 10 MB.'
      )

      feedback.warning('File size must not exceed 10 MB.')

      return
    }

    const token = localStorage.getItem('skwela_token')

    if (!token) {
      setScheduleImportError(
        'Your session has expired. Please log in again.'
      )

      feedback.error(
        'Your session has expired. Please log in again.'
      )

      return
    }

    setScheduleImportLoading(true)
    feedback.loading('Uploading schedule…', { progress: 0 })
    setScheduleImportError('')
    setSchedulePreview([])

    try {
      const formData = new FormData()

      formData.append('file', file)

      const response = await new Promise((resolve, reject) => {
        const request = new XMLHttpRequest()

        request.open(
          'POST',
          `${API_BASE_URL}/api/ScheduleAI/extract`
        )

        request.setRequestHeader(
          'Authorization',
          `Bearer ${token}`
        )

        request.upload.addEventListener('progress', event => {
          if (!event.lengthComputable) return

          feedback.updateLoading(
            'Uploading schedule…',
            Math.round((event.loaded / event.total) * 90)
          )
        })

        request.upload.addEventListener('load', () => {
          feedback.updateLoading('Analyzing schedule…', 92)
        })

        request.addEventListener('progress', event => {
          if (!event.lengthComputable) return

          feedback.updateLoading(
            'Analyzing schedule…',
            92 + Math.round((event.loaded / event.total) * 6)
          )
        })

        request.addEventListener('load', () => {
          feedback.updateLoading('Finalizing schedule…', 98)

          resolve({
            ok: request.status >= 200 && request.status < 300,
            responseText: request.responseText,
          })
        })

        request.addEventListener('error', () => {
          reject(
            new Error(
              `Cannot connect to the schedule service at ${API_BASE_URL}. Check your backend, network, and CORS settings.`
            )
          )
        })

        request.addEventListener('abort', () => {
          reject(new Error('Schedule upload was cancelled.'))
        })

        request.send(formData)
      })

      let result

      try {
        result = JSON.parse(response.responseText)
      } catch {
        throw new Error(
          'The server returned an invalid response.'
        )
      }

      if (!response.ok) {
        throw new Error(
          result.message || 'Schedule extraction failed.'
        )
      }

      const extractedSchedules = result.data?.schedules;

console.log("RAW API RESPONSE:", result);
console.log("EXTRACTED SCHEDULES:", extractedSchedules);

if (!Array.isArray(extractedSchedules)) {
  throw new Error(
    "Invalid API response. The schedules property is missing or is not an array."
  );
}

console.table(
  extractedSchedules.map((item) => ({
    day: item.day,
    subject: item.subject,
    startTime: item.startTime,
    endTime: item.endTime,
    room: item.room,
    instructor: item.instructor,
  }))
);
      const dayMap = {
        Monday: 0,
        Tuesday: 1,
        Wednesday: 2,
        Thursday: 3,
        Friday: 4,
        Saturday: 5,
        Sunday: 6,
      }

      const convertedSchedules = extractedSchedules.map(
        (item, index) => ({
          id: `ai-${Date.now()}-${index}`,
          day: dayMap[item.day],
          name:
            typeof item.subject === 'string'
              ? item.subject.trim()
              : '',
          start:
            typeof item.startTime === 'string'
              ? item.startTime.trim()
              : '',
          end:
            typeof item.endTime === 'string'
              ? item.endTime.trim()
              : '',
          room:
            typeof item.room === 'string'
              ? item.room.trim()
              : '',
          instructor:
            typeof item.instructor === 'string'
              ? item.instructor.trim()
              : '',
          color: 'blue',
        })
      )

      const validSchedules = convertedSchedules.filter(item => (
        Number.isInteger(item.day) &&
        item.name.length > 0 &&
        /^\d{2}:\d{2}$/.test(item.start) &&
        /^\d{2}:\d{2}$/.test(item.end) &&
        item.start < '24:00' &&
        item.end <= '23:59' &&
        item.end > item.start
      ))

      if (validSchedules.length === 0) {
        throw new Error(
          'No valid schedule entries were extracted. Please check your file.'
        )
      }

      setSchedulePreview(validSchedules)

      feedback.updateLoading('Schedule ready.', 100)
      feedback.info(
        `${validSchedules.length} class${validSchedules.length === 1 ? '' : 'es'} found. Review the schedule before importing.`
      )
    } catch (error) {
      console.error('Schedule extraction error:', error)

      setScheduleImportError(
        error instanceof Error
          ? error.message
          : 'Could not process the uploaded schedule.'
      )

      feedback.error(
        error instanceof Error
          ? error.message
          : 'Could not process the uploaded schedule.'
      )
    } finally {
      setScheduleImportLoading(false)
    }
  }

  function confirmScheduleImport() {
    if (!schedulePreview.length) return

    if (!userId) {
      feedback.error('Your account is still loading.')
      return
    }

    try {
      const storageKey = getUserStorageKey(
        userId,
        SCHEDULE_STORAGE_KEY
      )

      localStorage.setItem(
        storageKey,
        JSON.stringify(schedulePreview)
      )

      setScheduleClasses(schedulePreview)
      setScheduleTime(new Date())
      setSchedulePreview([])
      setScheduleImportError('')
      setScheduleImportOpen(false)
      navigateToPage('schedule')

      feedback.success('Your classes have been imported.')
    } catch (error) {
      feedback.error(
        error.message || 'Could not save the imported schedule.'
      )
    }
  }

  function cancelSchedulePreview() {
    setSchedulePreview([])
    setScheduleImportError('')
  }

  function openScheduleImport() {
    if (isGuest) {
      feedback.info(
        'AI schedule import requires a registered Skwela account. You can still add your classes manually.',
        {
          title: 'Registered Account Required',
          confirmLabel: 'Continue',
        }
      )

      setQuickActionsOpen(false)
      return
    }

    setScheduleImportError('')
    setSchedulePreview([])
    setQuickActionsOpen(false)
    setScheduleImportOpen(true)
  }

  /* Study note modal */

  const [noteModalOpen, setNoteModalOpen] = useState(false)
  const [uploadedFile, setUploadedFile] = useState(null)
  const fileRef = useRef(null)

  function handleFileChange(event) {
    if (event.target.files?.[0]) {
      setUploadedFile(event.target.files[0])
    }
  }

  /* Settings dropdown */

  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsRef = useRef(null)

  useEffect(() => {
    function outside(event) {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(event.target)
      ) {
        setSettingsOpen(false)
      }
    }

    document.addEventListener('mousedown', outside)

    return () => {
      document.removeEventListener('mousedown', outside)
    }
  }, [])

  function openSettings() {
    setSettingsOpen(false)
    navigate('/settings')
  }

  useEffect(() => {
    if (!scheduleImportOpen) return undefined

    function closeOnEscape(event) {
      if (event.key === 'Escape' && !scheduleImportLoading) {
        setScheduleImportOpen(false)
        setScheduleImportError('')
        setSchedulePreview([])
      }
    }

    window.addEventListener('keydown', closeOnEscape)

    return () => {
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [scheduleImportOpen, scheduleImportLoading])

  async function handleLogout() {
    const confirmed = await feedback.confirm({
      title: isGuest ? 'Exit guest session?' : 'Sign out?',
      message: isGuest
        ? 'You will return to the setup page. Your guest data will remain saved in this browser.'
        : 'You will need to sign in again to access your account.',
      confirmLabel: isGuest ? 'Exit guest session' : 'Sign out',
    })

    if (!confirmed) return

    try {
      beginLogoutTransition()
    } catch (error) {
      feedback.error(
        error.message || 'Could not sign out. Please try again.'
      )
    }
  }

  /* Active navigation */

  const [activeNav, setActiveNav] = useState(() => (
    Object.prototype.hasOwnProperty.call(
      PAGE_TITLES,
      location.state?.activePage
    )
      ? location.state.activePage
      : 'home'
  ))

  const [selectedNav, setSelectedNav] = useState(activeNav)
  const [visitedPages, setVisitedPages] = useState(() => new Set([activeNav]))

  useEffect(() => {
    const requestedPage = location.state?.activePage

    if (!Object.prototype.hasOwnProperty.call(PAGE_TITLES, requestedPage)) {
      return
    }

    setVisitedPages(current => (
      current.has(requestedPage)
        ? current
        : new Set([...current, requestedPage])
    ))
    setSelectedNav(requestedPage)
    setActiveNav(requestedPage)
  }, [location.state?.activePage])

  function refreshDashboardData() {
    if (!userId) return

    setTasks(readTaskItems(userId))
    setScheduleClasses(readScheduleClasses(userId))
    setScheduleTime(new Date())

    const savedStreak = localStorage.getItem(
      getUserStorageKey(userId, 'streak')
    )
    setStreak(Number(savedStreak || 0))

    const attendanceKey = getUserStorageKey(
      userId,
      'attendance_streak_enabled'
    )
    setAttendanceEnabled(localStorage.getItem(attendanceKey) !== 'false')
  }

  function navigateToPage(page) {
    if (!Object.prototype.hasOwnProperty.call(PAGE_TITLES, page)) return
    if (page === selectedNav) return

    if (page === 'home') {
      refreshDashboardData()
    }

    setVisitedPages(current => {
      if (current.has(page)) return current
      return new Set([...current, page])
    })

    setSelectedNav(page)
    setActiveNav(page)
  }

  function handleNavigate(page) {
    navigateToPage(page)
  }

  /* Dashboard calculations */

  const doneTasks = tasks.filter(task => task.done).length
  const totalTasks = tasks.length

  const currentMinutes =
    scheduleTime.getHours() * 60 +
    scheduleTime.getMinutes()

  const todayIndex = (scheduleTime.getDay() + 6) % 7

  const todayClasses = scheduleClasses
    .filter(item => (
      isValidScheduleClass(item) &&
      item.day === todayIndex
    ))
    .sort((first, second) => (
      scheduleTimeInMinutes(first.start) -
      scheduleTimeInMinutes(second.start)
    ))

  const currentClass = todayClasses.find(item => (
    scheduleTimeInMinutes(item.start) <= currentMinutes &&
    scheduleTimeInMinutes(item.end) > currentMinutes
  ))

  const nextTodayClass = todayClasses.find(item => (
    scheduleTimeInMinutes(item.start) > currentMinutes
  ))

  const scheduledOccurrences = getUpcomingSchedule(
    scheduleClasses,
    scheduleTime
  )

  const nearestUpcomingClass = scheduledOccurrences.find(
    item => item.startsAt > scheduleTime
  )

  const upcomingClasses = scheduledOccurrences.slice(0, 3)

  const todayHeadline = currentClass
    ? `${currentClass.name} is in progress`
    : nextTodayClass
      ? `Next class: ${nextTodayClass.name}`
      : todayClasses.length
        ? 'All classes finished'
        : 'No classes today'

  const todayMessage = currentClass
    ? `Until ${formatScheduleTime(currentClass.end)}${currentClass.room ? ` · ${currentClass.room}` : ''}`
    : nextTodayClass
      ? `${formatScheduleTime(nextTodayClass.start)}${nextTodayClass.room ? ` · ${nextTodayClass.room}` : ''}`
      : todayClasses.length
        ? `You had ${todayClasses.length} ${todayClasses.length === 1 ? 'class' : 'classes'} today.`
        : 'Enjoy your break, bro.'

  /* Account loading and error screens */

  if (accountLoading) {
    return <AccountLoadingSkeleton />
  }

  if (accountError || !userId) {
    return (
      <div
        className="home-page"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
        }}
      >
        <h2>Unable to load your account</h2>

        <p>
          {accountError || 'Please sign in again.'}
        </p>

        <button
          type="button"
          onClick={() => navigate('/setup', { replace: true })}
        >
          Return to Setup
        </button>
      </div>
    )
  }

  /* Render */

  return (
    <div
      className={`home-page${activeNav === 'home' ? ' home-mode' : ''}${activeNav === 'study' ? ' study-mode' : ''}${activeNav === 'gwa' ? ' gwa-mode' : ''}${activeNav === 'schedule' ? ' schedule-mode' : ''}${activeNav === 'tasks' ? ' tasks-mode' : ''}`}
    >
      <aside className="home-sidebar">
        <div className="home-sidebar-brand">
          <img
            className="owl"
            src={startImage}
            alt=""
          />

          <span>ESKWELA TA</span>
        </div>

        <Navbar
          activePage={selectedNav}
          onNavigate={handleNavigate}
          placement="sidebar"
        />

        <div className="home-sidebar-footer">
          <div className="home-sidebar-user">
            <div className="user-avatar">
              {initials}
            </div>

            <div className="user-info">
              <div className="user-name">
                {displayName}
              </div>

              <div className="user-role">
                {isGuest ? 'Guest Student' : 'Student'}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <header
        className={`home-topbar${['home', 'study', 'gwa'].includes(activeNav) ? ' home-topbar-themed' : ''}${activeNav === 'study' ? ' study-topbar' : ''}${activeNav === 'gwa' ? ' gwa-topbar' : ''}`}
      >
        <div className="home-topbar-left">
          <h1>{PAGE_TITLES[activeNav]}</h1>

          <p>
            {activeNav === 'home'
              ? 'Stay on track, achieve more. ✨'
              : activeNav === 'study'
                ? 'Study well - Owly'
                : activeNav === 'gwa'
                  ? 'Track your progress and achieve more.'
                  : today()}
          </p>
        </div>

        <div className="home-topbar-right">
          {activeNav === 'home' ? (
            <>
              <button
                className="topbar-btn"
                type="button"
                title="Refresh dashboard"
                aria-label="Refresh dashboard"
                onClick={refreshDashboardData}
              >
                ↻
              </button>

              <button
                className="topbar-btn"
                type="button"
                title="Open schedule"
                aria-label="Open schedule"
                onClick={() => navigateToPage('schedule')}
              >
                <ScheduleIcon />
              </button>
            </>
          ) : attendanceEnabled &&
            activeNav !== 'study' &&
            activeNav !== 'gwa' ? (
            <div className="topbar-streak">
              <svg
                className="topbar-streak-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M12 2.5C9.4 6.3 5.2 11 5.2 15.1a6.8 6.8 0 0 0 13.6 0C18.8 11 14.6 6.3 12 2.5Z"
                  fill="currentColor"
                />

                <path
                  d="M9 16.5a3 3 0 0 0 3 3"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>

              <strong>{streak}</strong>
              <span className="topbar-streak-label">streak</span>
            </div>
          ) : null}

          {activeNav !== 'home' && (
            ['study', 'gwa'].includes(activeNav) ? (
              <img
                className="topbar-settings-logo"
                src={owlLogo}
                alt="Eskwela Ta owl"
              />
            ) : (
              <div
                style={{ position: 'relative' }}
                ref={settingsRef}
              >
                <button
                  className="topbar-btn"
                  type="button"
                  aria-label="Settings"
                  aria-expanded={settingsOpen}
                  onClick={() => setSettingsOpen(open => !open)}
                  title="Settings"
                >
                  <SettingsGearIcon />
                </button>

                {settingsOpen && (
                  <div className="settings-dropdown">
                    <button
                      type="button"
                      onClick={openSettings}
                    >
                      👤 &nbsp;Profile &amp; Settings
                    </button>

                    {!isGuest && (
                      <>
                        <hr />
                        <button
                          className="danger"
                          type="button"
                          onClick={handleLogout}
                        >
                          🚪 &nbsp;Sign out
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </header>

      <main
        className={`home-content${['study', 'gwa'].includes(activeNav) ? ' has-themed-topbar' : ''}${activeNav === 'schedule' ? ' schedule-content' : ''}`}
      >
        {visitedPages.has('tasks') && (
          <PageTransition
            active={isHomepageRoute && activeNav === 'tasks'}
            className="home-page-section"
          >
            <TasksEvents
              accountId={userId}
              isActive={activeNav === 'tasks'}
            />
          </PageTransition>
        )}

        {visitedPages.has('schedule') && (
          <PageTransition
            active={isHomepageRoute && activeNav === 'schedule'}
            className="home-page-section"
          >
            <Schedule
              accountId={userId}
              isActive={activeNav === 'schedule'}
            />
          </PageTransition>
        )}

        {visitedPages.has('study') && (
          <PageTransition
            active={isHomepageRoute && activeNav === 'study'}
            className="home-page-section"
          >
            <Study />
          </PageTransition>
        )}

        {visitedPages.has('gwa') && (
          <PageTransition
            active={isHomepageRoute && activeNav === 'gwa'}
            className="home-page-section"
          >
            <GwaCalculato />
          </PageTransition>
        )}

        {visitedPages.has('home') && (
          <PageTransition
            active={isHomepageRoute && activeNav === 'home'}
            className="home-page-section"
          >
          <>
            <section className="home-hero">
              <div className="home-hero-brand">
                ESKWELA TA
              </div>

              <img
                className="home-mascot"
                src={startImage}
                alt="Eskwela Ta mascot"
              />

              <div className="home-speech">
                <strong>Hello, {displayName}!</strong>
                <span>{verse.text}</span>
                <small>{verse.ref}</small>
              </div>

              <div className="home-hero-spacer" />

              {attendanceEnabled && (
                <div
                  className="home-hero-streak"
                  aria-label={`${streak} day streak`}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 2.5C9.4 6.3 5.2 11 5.2 15.1a6.8 6.8 0 0 0 13.6 0C18.8 11 14.6 6.3 12 2.5Z"
                      fill="currentColor"
                    />

                    <path
                      d="M9 16.5a3 3 0 0 0 3 3"
                      fill="none"
                      stroke="#fff"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>

                  <span>{streak}</span>
                </div>
              )}

              <div className="home-hero-settings">
                <button
                  className="home-hero-settings-button"
                  type="button"
                  aria-label="Settings"
                  title="Settings"
                  onClick={openSettings}
                >
                  <SettingsGearIcon />
                </button>
              </div>
            </section>

            <div className="home-grid">
              <div>
                <div className="home-today">
                  <svg
                    className="home-today-icon"
                    viewBox="0 0 32 32"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 7.5h8a6 6 0 0 1 6 6v13a5 5 0 0 0-5-4H4zM28 7.5h-8a6 6 0 0 0-2 0M18 26.5a5 5 0 0 1 5-4h5v-15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />

                    <path
                      d="M18 13.5v13a5 5 0 0 1 5-4h5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <div>
                    <h2>{todayHeadline}</h2>
                    <p>{todayMessage}</p>
                  </div>
                </div>

                <button
                  className="home-note"
                  onClick={() => navigateToPage('study')}
                >
                  <div
                    className="home-note-icon"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24">
                      <path
                        d="M4 4h13v13H4z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />

                      <path
                        d="m9 15 1.2-3.2L18.6 3.4a1.7 1.7 0 0 1 2.4 2.4l-8.4 8.4L9 15Z"
                        fill="currentColor"
                      />

                      <path
                        d="M7 20h13"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="home-note-text">
                    <strong>Make a study note</strong>
                    <span>Upload PDF to convert into a Note</span>
                  </div>
                </button>

                <div className="home-card home-classes-card">
                  <div className="home-card-header">
                    <div className="home-card-title">
                      <span className="home-section-line" />
                      Classes
                    </div>

                    <span className="home-card-count">
                      {upcomingClasses.length}
                    </span>
                  </div>

                  {!nearestUpcomingClass ? (
                    <div className="home-card-body">
                      <div className="home-empty">
                        <span aria-hidden="true">
                          <svg viewBox="0 0 24 24">
                            <path
                              d="M7 3h10l-1 5 4 3v2H4v-2l4-3-1-5ZM8 13l1.5 3h5L16 13M7 20h10M9 16v2m6-2v2"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>

                        <p>No upcoming classes</p>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="home-card-body home-class-list"
                      aria-label="Next upcoming class"
                    >
                      <div
                        className="home-class-item"
                        key={nearestUpcomingClass.id}
                      >
                        <div
                          className={`schedule-dot ${nearestUpcomingClass.color || 'blue'}`}
                        />

                        <div className="home-class-info">
                          <div className="schedule-name">
                            {nearestUpcomingClass.name}
                          </div>

                          <div className="schedule-time">
                            {nearestUpcomingClass.startsAt.toDateString() ===
                            scheduleTime.toDateString()
                              ? ''
                              : `${nearestUpcomingClass.startsAt.toLocaleDateString(
                                  undefined,
                                  { weekday: 'short' }
                                )} · `}

                            {formatScheduleTime(nearestUpcomingClass.start)}
                            {' – '}
                            {formatScheduleTime(nearestUpcomingClass.end)}
                          </div>

                          {(nearestUpcomingClass.instructor ||
                            nearestUpcomingClass.room) && (
                            <div className="home-class-meta">
                              {nearestUpcomingClass.instructor && (
                                <span>
                                  Instructor: {nearestUpcomingClass.instructor}
                                </span>
                              )}
                              {nearestUpcomingClass.instructor &&
                                nearestUpcomingClass.room &&
                                ' · '}
                              {nearestUpcomingClass.room && (
                                <span>Room: {nearestUpcomingClass.room}</span>
                              )}
                            </div>
                          )}

                          <div className="home-class-status upcoming">
                            Up next
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="home-card">
                  <div className="home-card-header">
                    <div className="home-card-title">
                      <span className="home-section-line" />
                      Tasks &amp; Deadlines
                    </div>

                    <span className="home-card-count">
                      {doneTasks}/{totalTasks}
                    </span>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="home-card-body">
                      <div className="home-empty">
                        <span aria-hidden="true">
                          <svg viewBox="0 0 24 24">
                            <path
                              d="M8 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-2M9 3h6v4H9zM8 11h8m-8 4h8"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>

                        <p>No tasks yet</p>
                      </div>
                    </div>
                  ) : (
                    <div className="home-task-list">
                      {tasks.map(task => {
                        const isOverdue =
                          task.due &&
                          !task.done &&
                          new Date(task.due) < new Date()

                        return (
                          <div
                            key={task.id}
                            className="home-task-item"
                          >
                            <button
                              className={`task-check${task.done ? ' done' : ''}`}
                              onClick={() => toggleTask(task.id)}
                            >
                              {task.done && '✓'}
                            </button>

                            <div className="task-info">
                              <div
                                className={`task-name${task.done ? ' done' : ''}`}
                              >
                                {task.name}
                              </div>

                              {task.due && (
                                <div
                                  className={`task-due${isOverdue ? ' overdue' : ''}`}
                                >
                                  {isOverdue ? '⚠ ' : ''}
                                  Due:{' '}
                                  {new Date(task.due).toLocaleDateString(
                                    'en-PH',
                                    {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    }
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              className="task-delete"
                              onClick={() => deleteTask(task.id)}
                            >
                              ×
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <button
                  className="home-add-task-trigger"
                  type="button"
                  onClick={() => setAddItemModalOpen(true)}
                >
                  ＋ Add task
                </button>
              </div>

              <div className="home-right">
                <div className="home-card">
                  <div className="home-card-header">
                    <div className="home-card-title">
                      <span className="home-section-line" />
                      Quick Stats
                    </div>
                  </div>

                  <div className="stat-grid">
                    <div className="stat-box">
                      <div className="stat-num">
                        {totalTasks}
                      </div>

                      <div className="stat-label">
                        Total Tasks
                      </div>
                    </div>

                    <div className="stat-box">
                      <div className="stat-num">
                        {doneTasks}
                      </div>

                      <div className="stat-label">
                        Completed
                      </div>
                    </div>

                    <div className="stat-box">
                      <div className="stat-num">
                        {totalTasks - doneTasks}
                      </div>

                      <div className="stat-label">
                        Remaining
                      </div>
                    </div>

                    {attendanceEnabled && (
                      <div className="stat-box">
                        <div className="stat-num">
                          {streak}
                        </div>

                        <div className="stat-label">
                          Day Streak
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="home-card">
                  <div className="home-card-header">
                    <div className="home-card-title">
                      <span className="home-section-line" />
                      Upcoming
                    </div>
                  </div>

                  <div className="schedule-list">
                    {upcomingClasses.length ? (
                      upcomingClasses.map(classItem => {
                        const inProgress =
                          classItem.startsAt <= scheduleTime &&
                          classItem.endsAt > scheduleTime

                        const dayLabel =
                          classItem.startsAt.toDateString() ===
                          scheduleTime.toDateString()
                            ? 'Today'
                            : classItem.startsAt.toLocaleDateString(
                                undefined,
                                {
                                  weekday: 'short',
                                }
                              )

                        return (
                          <div
                            key={classItem.id}
                            className="schedule-item"
                          >
                            <div
                              className={`schedule-dot ${classItem.color || 'blue'}`}
                            />

                            <div className="schedule-info">
                              <div className="schedule-name">
                                {classItem.name}
                              </div>

                              <div className="schedule-time">
                                {inProgress
                                  ? `Now · until ${formatScheduleTime(classItem.end)}`
                                  : `${dayLabel} · ${formatScheduleTime(classItem.start)}`}
                              </div>
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <div className="schedule-item">
                        <div className="schedule-dot" />

                        <div className="schedule-info">
                          <div className="schedule-name">
                            No upcoming classes
                          </div>

                          <div className="schedule-time">
                            Add classes to your schedule
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="home-card">
                  <div className="home-card-header">
                    <div className="home-card-title">
                      <span className="home-section-line" />
                      Verse of the Day
                    </div>
                  </div>

                  <div className="home-card-body">
                    <p className="home-verse-text">
                      {verse.text}
                    </p>

                    <p className="home-verse-reference">
                      {verse.ref}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </>
          </PageTransition>
        )}
      </main>

      <Navbar
        activePage={selectedNav}
        onNavigate={handleNavigate}
      />

      <ClassReminderNotification
        classItem={nearestUpcomingClass}
        displayName={displayName}
        scheduleTime={scheduleTime}
        userId={userId}
      />

      {/* Quick Actions */}

      {activeNav === 'home' && (
        <>
          {quickActionsOpen && (
            <div
              className="home-quick-actions"
              aria-label="Quick actions"
            >
              <button
                type="button"
                className="home-quick-action"
                onClick={openScheduleImport}
              >
                <span>Upload schedule</span>
                <i className="upload">+</i>
              </button>

              <button
                type="button"
                className="home-quick-action"
                onClick={() => {
                  setQuickActionsOpen(false)
                  navigateToPage('schedule')
                }}
              >
                <span>Edit schedule</span>
                <i className="edit">+</i>
              </button>

              <button
                type="button"
                className="home-quick-action"
                onClick={() => {
                  setQuickActionsOpen(false)
                  navigateToPage('study')
                }}
              >
                <span>Study note</span>
                <i className="study">+</i>
              </button>
            </div>
          )}

          <button
            className={`home-floating-add${quickActionsOpen ? ' open' : ''}`}
            type="button"
            aria-label={
              quickActionsOpen
                ? 'Close quick actions'
                : 'Open quick actions'
            }
            aria-expanded={quickActionsOpen}
            title={
              quickActionsOpen
                ? 'Close quick actions'
                : 'Open quick actions'
            }
            onClick={() => setQuickActionsOpen(open => !open)}
          >
            {quickActionsOpen ? '×' : '+'}
          </button>
        </>
      )}

      {/* Schedule Import Modal */}

      {scheduleImportOpen && (
        <div
          className="schedule-import-overlay"
          onClick={event => {
            if (
              event.target === event.currentTarget &&
              !scheduleImportLoading
            ) {
              setScheduleImportOpen(false)
              setScheduleImportError('')
              setSchedulePreview([])
            }
          }}
        >
          <section
            className="schedule-import-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-import-title"
          >
            <header className="schedule-import-header">
              <button
                className="schedule-import-back"
                type="button"
                aria-label="Back"
                disabled={scheduleImportLoading}
                onClick={() => {
                  setScheduleImportOpen(false)
                  setScheduleImportError('')
                  setSchedulePreview([])
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m15 18-6-6 6-6M9 12h12" />
                </svg>
              </button>

              <h2 id="schedule-import-title">
                Import Schedule
              </h2>

              <span aria-hidden="true" />
            </header>

            {!schedulePreview.length && (
              <>
                <button
                  className="schedule-import-upload"
                  type="button"
                  autoFocus
                  disabled={scheduleImportLoading || isGuest}
                  onClick={() => scheduleFileRef.current?.click()}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 16V4m0 0L8 8m4-4 4 4M5 14v5h14v-5" />
                  </svg>

                  {scheduleImportLoading
                    ? 'Analyzing schedule...'
                    : isGuest
                      ? 'Register to use AI import'
                      : 'Upload schedule'}
                </button>

                <input
                  ref={scheduleFileRef}
                  className="schedule-import-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  aria-label="Choose a schedule image or PDF"
                  onChange={handleScheduleUpload}
                  disabled={scheduleImportLoading || isGuest}
                />

                <p
                  style={{
                    textAlign: 'center',
                    fontSize: '13px',
                    marginTop: '10px',
                  }}
                >
                  {isGuest
                    ? 'Guest users can add classes manually. Register to use AI schedule import.'
                    : (
                      <>
                        Upload a schedule image or PDF.
                        <br />
                        JPG, PNG, WEBP, or PDF. Maximum 10 MB.
                      </>
                    )}
                </p>
              </>
            )}

            {scheduleImportLoading && (
              <div
                style={{
                  padding: '20px',
                  textAlign: 'center',
                }}
              >
                <p>AI is analyzing your schedule...</p>
                <p>Please wait. This may take a moment.</p>
              </div>
            )}

            {scheduleImportError && (
              <p
                className="schedule-import-error"
                role="alert"
              >
                {scheduleImportError}
              </p>
            )}

            {schedulePreview.length > 0 && (
              <div
                style={{
                  marginTop: '20px',
                  width: '100%',
                }}
              >
                <h3>Extracted Schedule</h3>

                <p>
                  SkwelaTa found {schedulePreview.length} schedule entries.
                  Review them before saving.
                </p>

                <div
                  style={{
                    maxHeight: '280px',
                    overflowY: 'auto',
                  }}
                >
                  {schedulePreview.map(item => (
                    <div
                      key={item.id}
                      style={{
                        padding: '12px',
                        marginBottom: '10px',
                        border: '1px solid var(--border-color, #ddd)',
                        borderRadius: '10px',
                      }}
                    >
                      <strong>{item.name}</strong>

                      <p>{WEEKDAYS[item.day]}</p>

                      <p>
                        {formatScheduleTime(item.start)}
                        {' - '}
                        {formatScheduleTime(item.end)}
                      </p>

                      <p>
                        Room: {item.room || 'Not specified'}
                      </p>

                      <p>
                        Instructor: {item.instructor || 'Not specified'}
                      </p>
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '10px',
                    marginTop: '15px',
                  }}
                >
                  <button
                    type="button"
                    className="schedule-import-manual"
                    onClick={cancelSchedulePreview}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="schedule-import-upload"
                    onClick={confirmScheduleImport}
                  >
                    Confirm and Save Schedule
                  </button>
                </div>
              </div>
            )}

            {!schedulePreview.length && (
              <>
                <span className="schedule-import-or">
                  Or
                </span>

                <button
                  className="schedule-import-manual"
                  type="button"
                  onClick={() => {
                    setScheduleImportOpen(false)
                    setScheduleImportError('')
                    navigateToPage('schedule')
                  }}
                >
                  EDIT schedule manually
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {/* Add Task Modal */}

      {addItemModalOpen && (
        <AddItemModal
          onClose={() => setAddItemModalOpen(false)}
          onAdd={addHomeItem}
        />
      )}

      {/* Study Note Modal */}

      {noteModalOpen && (
        <div
          className="modal-overlay"
          onClick={event => {
            if (event.target === event.currentTarget) {
              setNoteModalOpen(false)
              setUploadedFile(null)
            }
          }}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
          >
            <h2>📝 Make a Study Note</h2>

            <div className="note-modal-body">
              <label
                className="note-upload-zone"
                htmlFor="pdf-upload"
              >
                <span>📄</span>

                {uploadedFile ? (
                  <span className="note-upload-name">
                    ✓ {uploadedFile.name}
                  </span>
                ) : (
                  <>
                    Click to upload a PDF
                    <br />
                    <small>or drag and drop it here</small>
                  </>
                )}

                <input
                  id="pdf-upload"
                  type="file"
                  accept="application/pdf"
                  ref={fileRef}
                  onChange={handleFileChange}
                />
              </label>
            </div>

            <div className="modal-actions">
              <button
                className="btn-cancel"
                onClick={() => {
                  setNoteModalOpen(false)
                  setUploadedFile(null)
                }}
              >
                Cancel
              </button>

              <button
                className="btn-add"
                disabled={!uploadedFile}
                style={{
                  opacity: uploadedFile ? 1 : 0.5,
                  cursor: uploadedFile
                    ? 'pointer'
                    : 'not-allowed',
                }}
                onClick={() => {
                  feedback.info(
                    'PDF-to-note conversion is not available yet. Your selected file has not been uploaded.'
                  )

                  setNoteModalOpen(false)
                  setUploadedFile(null)
                }}
              >
                Convert to Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
