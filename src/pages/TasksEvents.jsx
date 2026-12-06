
import { useState, useRef, useEffect, useCallback } from 'react'
import owlImage from '../assets/owl1-transparent.png'
import { apiRequest, getUserProfile } from '../services/api'
import { useFeedback } from '../components/feedback-context.js'
import { ModalCloseButton } from '../components/ModalControls.jsx'
import '../styles/TasksEvents.css'
import '../styles/modal-system.css'

/* ============================================================
   CONSTANTS & HELPERS
   ============================================================ */

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DAYS_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const DOW_LABELS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const CATEGORIES = ['General','BSIT PARSERS','Math','Science','English','Filipino','PE','Others']

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
}

function pad(n) {
  return String(n).padStart(2,'0')
}

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
}

function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso + 'T00:00:00')
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

function formatTime(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const ampm = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 || 12
  return `${hour}:${pad(m)} ${ampm}`
}

function daysUntil(iso) {
  if (!iso) return null
  const now = new Date()
  now.setHours(0,0,0,0)
  const due = new Date(iso + 'T00:00:00')
  return Math.ceil((due - now) / 86400000)
}

function getBadge(item) {
  const d = daysUntil(item.due)

  if (d === null) return null
  if (d < 0) return { text: `${Math.abs(d)}d late`, cls: 'overdue' }
  if (d === 0) return { text: 'Today', cls: 'soon' }
  if (d <= 3) return { text: `in ${d}d`, cls: 'soon' }

  return { text: `in ${d}d`, cls: 'far' }
}

function groupBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = fn(item)
    ;(acc[key] = acc[key] || []).push(item)
    return acc
  }, {})
}

function nextDueInGroup(items) {
  const pending = items
    .filter(i => !i.done && i.due)
    .sort((a,b) => a.due.localeCompare(b.due))

  return pending[0]?.due || null
}

/*
  Registered account:
  skwela_user_12_te_items

  Guest account:
  skwela_guest-XXXXXXXX_te_items

  Each account has its own localStorage namespace.
*/

function getUserStorageKey(userId, key) {
  if (userId === null || userId === undefined || userId === '') {
    throw new Error('User account has not been identified.')
  }

  const id = String(userId)

  if (id.startsWith('guest-')) {
    return `skwela_${id}_${key}`
  }

  return `skwela_user_${id}_${key}`
}

function loadUserData(userId, key, defaultValue) {
  try {
    const storageKey = getUserStorageKey(userId, key)
    const storedValue = localStorage.getItem(storageKey)

    if (storedValue === null) {
      return defaultValue
    }

    const parsed = JSON.parse(storedValue)

    return parsed ?? defaultValue
  } catch (error) {
    console.error(`Unable to load ${key}:`, error)
    return defaultValue
  }
}

function saveUserData(userId, key, value) {
  const storageKey = getUserStorageKey(userId, key)
  localStorage.setItem(storageKey, JSON.stringify(value))
}

/* ============================================================
   GOOGLE CLASSROOM HELPERS
   ============================================================ */

function getClassroomDueDate(assignment) {
  const dueDate = assignment?.dueDate

  if (!dueDate?.year || !dueDate?.month || !dueDate?.day) {
    return ''
  }

  return `${dueDate.year}-${pad(dueDate.month)}-${pad(dueDate.day)}`
}

function getClassroomDueTime(assignment) {
  const dueTime = assignment?.dueTime

  if (!dueTime) return ''

  const hours = dueTime.hours ?? 0
  const minutes = dueTime.minutes ?? 0

  return formatTime(`${pad(hours)}:${pad(minutes)}`)
}

/* ============================================================
   CALENDAR
   ============================================================ */

function Calendar({ selected, onChange, minDate }) {
  const init = selected
    ? new Date(selected + 'T00:00:00')
    : new Date()

  const [view, setView] = useState({
    y: init.getFullYear(),
    m: init.getMonth()
  })

  function prev() {
    setView(v =>
      v.m === 0
        ? { y: v.y-1, m: 11 }
        : { y: v.y, m: v.m-1 }
    )
  }

  function next() {
    setView(v =>
      v.m === 11
        ? { y: v.y+1, m: 0 }
        : { y: v.y, m: v.m+1 }
    )
  }

  const firstDay = new Date(view.y, view.m, 1).getDay()
  const daysInMonth = new Date(view.y, view.m+1, 0).getDate()
  const daysInPrev = new Date(view.y, view.m, 0).getDate()

  const cells = []

  for (let i = firstDay-1; i >= 0; i--) {
    cells.push({ day: daysInPrev-i, cur: false })
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, cur: true })
  }

  while (cells.length % 7 !== 0) {
    cells.push({
      day: cells.length - firstDay - daysInMonth + 1,
      cur: false
    })
  }

  function iso(cell) {
    if (!cell.cur) return null
    return `${view.y}-${pad(view.m+1)}-${pad(cell.day)}`
  }

  return (
    <div className="te-calendar">
      <div className="te-cal-header">
        <button type="button" className="te-cal-nav" onClick={prev}>‹</button>

        <span className="te-cal-month">
          {MONTHS_LONG[view.m]} {view.y}
        </span>

        <button type="button" className="te-cal-nav" onClick={next}>›</button>
      </div>

      <div className="te-cal-grid">
        {DAYS_SHORT.map(d => (
          <div key={d} className="te-cal-dow">{d}</div>
        ))}

        {cells.map((cell, i) => {
          const cellIso = iso(cell)
          const isToday = cellIso === todayISO()
          const isSel = cellIso === selected
          const tooEarly = minDate && cellIso && cellIso < minDate

          return (
            <button
              type="button"
              key={i}
              className={[
                'te-cal-day',
                !cell.cur ? 'other-month' : '',
                isToday ? 'today' : '',
                isSel ? 'selected' : '',
              ].join(' ')}
              onClick={() => cellIso && !tooEarly && onChange(cellIso)}
              disabled={!cell.cur || tooEarly}
            >
              {cell.day}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ============================================================
   SWIPEABLE CARD
   ============================================================ */

function SwipeCard({ children, onDone, onCancel }) {
  const ref = useRef(null)
  const start = useRef(null)
  const [dx, setDx] = useState(0)
  const [action, setAction] = useState(null)

  function pointerDown(e) {
    start.current = e.touches
      ? e.touches[0].clientX
      : e.clientX

    setAction(null)
  }

  function pointerMove(e) {
    if (start.current === null) return

    const x = (
      e.touches ? e.touches[0].clientX : e.clientX
    ) - start.current

    setDx(x)

    if (x > 60) setAction('done')
    else if (x < -60) setAction('cancel')
    else setAction(null)
  }

  function pointerUp() {
    if (action === 'done') {
      onDone()
    } else if (action === 'cancel') {
      onCancel()
    }

    setDx(0)
    setAction(null)
    start.current = null
  }

  const bg =
    action === 'done'
      ? '#d4edda'
      : action === 'cancel'
        ? '#f8d7da'
        : '#fff'

  const style = {
    transform: `translateX(${dx}px)`,
    background: bg,
    transition: start.current
      ? 'none'
      : 'transform 0.2s, background 0.2s',
  }

  return (
    <div
      ref={ref}
      style={style}
      onMouseDown={pointerDown}
      onMouseMove={pointerMove}
      onMouseUp={pointerUp}
      onMouseLeave={pointerUp}
      onTouchStart={pointerDown}
      onTouchMove={pointerMove}
      onTouchEnd={pointerUp}
    >
      {children}
    </div>
  )
}

/* ============================================================
   CHOOSE TYPE SHEET
   ============================================================ */

function ChooseTypeSheet({ onClose, onChoose }) {
  return (
    <div
      className="te-overlay skwela-modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="te-modal skwela-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="te-choose-title"
      >
        <ModalCloseButton onClick={onClose} />
        <p id="te-choose-title" className="te-choose-title">
          WHAT DO YOU WANT TO ADD?
        </p>

        <button
          className="te-choose-option"
          onClick={() => onChoose('task')}
        >
          <div className="te-choose-option-icon blue skwela-modal-option-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="5" y="4" width="14" height="17" rx="2" />
              <path d="M9 4V3h6v1M9 9h6M9 13h6M9 17h4" />
            </svg>
          </div>

          <div className="te-choose-option-text">
            <strong>Task</strong>
            <span>A single to-do with a due date, like an assignment or quiz</span>
          </div>

          <span className="te-choose-option-arrow">›</span>
        </button>

        <button
          className="te-choose-option"
          onClick={() => onChoose('event')}
        >
          <div className="te-choose-option-icon orange skwela-modal-option-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M7 3v4M17 3v4M3 10h18M8 14h3M13 14h3M8 18h3" />
            </svg>
          </div>

          <div className="te-choose-option-text">
            <strong>Event</strong>
            <span>Spans several days, like "Exam days" or a school activity</span>
          </div>

          <span className="te-choose-option-arrow">›</span>
        </button>

      </div>
    </div>
  )
}

/* ============================================================
   TASK FORM MODAL
   ============================================================ */

function TaskFormModal({ onClose, onAdd, editItem }) {
  const [name, setName] = useState(editItem?.name || '')
  const [due, setDue] = useState(editItem?.due || addDays(todayISO(), 7))
  const [remindTime, setRTime] = useState(editItem?.remindTime || '07:00')
  const [remindBefore, setRB] = useState(editItem?.remindBefore ?? true)
  const [category, setCat] = useState(editItem?.category || 'General')
  const [quickSel, setQuick] = useState('')
  const [showCal, setShowCal] = useState(false)
  const [nameErr, setNameErr] = useState(false)

  function applyQuick(label) {
    setQuick(label)
    setShowCal(false)

    if (label === 'Tomorrow') setDue(addDays(todayISO(), 1))
    if (label === 'In 3 days') setDue(addDays(todayISO(), 3))
    if (label === 'Next week') setDue(addDays(todayISO(), 7))
  }

  function submit(e) {
    e.preventDefault()

    if (!name.trim()) {
      setNameErr(true)
      return
    }

    onAdd({
      id: editItem?.id || Date.now(),
      type: 'task',
      name: name.trim(),
      due,
      remindTime,
      remindBefore,
      category,
      done: editItem?.done ?? false,
      completedAt: editItem?.completedAt,
      createdAt: editItem?.createdAt || new Date().toISOString(),
    })
  }

  return (
    <div
      className="te-overlay skwela-modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="te-modal te-modal-scroll skwela-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="te-task-title"
      >
        <ModalCloseButton onClick={onClose} />
        <p className="te-form-title">
          {editItem ? 'EDIT TASK' : 'NEW TASK'}
        </p>

        <h2 id="te-task-title" className="te-form-heading">
          {editItem ? 'EDIT TASK' : 'NEW TASK'}
        </h2>

        <form onSubmit={submit}>
          <input
            className={`te-name-input${nameErr ? ' error' : ''}`}
            placeholder="e.g., Change assignment"
            value={name}
            onChange={e => {
              setName(e.target.value)
              setNameErr(false)
            }}
            autoFocus
          />

          {nameErr && (
            <p style={{ color:'#d9534f', fontSize:11, margin:'-10px 0 10px' }}>
              Task name is required.
            </p>
          )}

          <button
            type="button"
            className="te-row-btn"
            style={{ marginBottom:6, position:'relative' }}
            onClick={() => setShowCal(c => !c)}
          >
            <span className="te-row-btn-icon skwela-modal-inline-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M7 3v4M17 3v4M3 10h18M8 14h3M13 14h3" />
              </svg>
            </span>

            <div className="te-row-btn-body">
              <div className="te-row-btn-label">
                {formatDate(due) || 'Pick a date'}
              </div>

              <div className="te-row-btn-sub">Tap to change</div>
            </div>

            <span className="te-row-btn-arrow">
              {showCal ? '∧' : '›'}
            </span>
          </button>

          {showCal && (
            <Calendar
              selected={due}
              minDate={todayISO()}
              onChange={d => {
                setDue(d)
                setShowCal(false)
                setQuick('')
              }}
            />
          )}

          <div className="te-quick-dates">
            {['Tomorrow','In 3 days','Next week'].map(q => (
              <button
                key={q}
                type="button"
                className={`te-quick-chip${quickSel === q ? ' active' : ''}`}
                onClick={() => applyQuick(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="te-row-btn" style={{ cursor:'default' }}>
            <span className="te-row-btn-icon skwela-modal-inline-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
            </span>

            <div className="te-row-btn-body">
              <div className="te-row-btn-label">Remind me</div>
              <div className="te-row-btn-sub">{formatTime(remindTime)}</div>
            </div>

            <input
              type="time"
              value={remindTime}
              onChange={e => setRTime(e.target.value)}
              className="te-time-input"
              style={{ marginLeft:'auto' }}
            />
          </div>

          <div className="te-toggle-row">
            <span className="te-toggle-icon skwela-modal-inline-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 8-8 8-16Z" />
                <path d="M4 21c3-5 7-8 12-11" />
              </svg>
            </span>

            <div className="te-toggle-body">
              <div className="te-toggle-label">Remind me before due</div>

              <div className="te-toggle-sub">
                {remindBefore ? 'On - 1 day before due date' : 'Off'}
              </div>
            </div>

            <label className="te-toggle">
              <input
                type="checkbox"
                checked={remindBefore}
                onChange={e => setRB(e.target.checked)}
              />
              <span className="te-toggle-track" />
            </label>
          </div>

          <div className="te-category-row">
            <div className="te-category-cb" />
            <span className="te-category-label">Category:</span>

            <select
              className="te-category-select"
              value={category}
              onChange={e => setCat(e.target.value)}
            >
              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>

            <span style={{ color:'#c0d4e8', fontSize:14 }}>›</span>
          </div>

          <div className="te-form-actions skwela-modal-actions">
            <button
              type="submit"
              className="te-btn-submit"
              style={{ background:'#f5a623' }}
            >
              {editItem ? 'Save Changes' : 'Add Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================
   EVENT FORM MODAL
   ============================================================ */

function EventFormModal({ onClose, onAdd, editItem }) {
  const [name, setName] = useState(editItem?.name || '')
  const [start, setStart] = useState(editItem?.startDate || todayISO())
  const [duration, setDur] = useState(editItem?.duration || 5)
  const [category, setCat] = useState(editItem?.category || 'General')
  const [nameErr, setNErr] = useState(false)

  function submit(e) {
    e.preventDefault()

    if (!name.trim()) {
      setNErr(true)
      return
    }

    onAdd({
      id: editItem?.id || Date.now(),
      type: 'event',
      name: name.trim(),
      due: addDays(start, duration - 1),
      startDate: start,
      duration,
      category,
      done: editItem?.done ?? false,
      completedAt: editItem?.completedAt,
      createdAt: editItem?.createdAt || new Date().toISOString(),
    })
  }

  return (
    <div
      className="te-overlay skwela-modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="te-modal te-modal-scroll skwela-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="te-event-title"
      >
        <ModalCloseButton onClick={onClose} />
        <p className="te-form-title">
          {editItem ? 'EDIT EVENT' : 'NEW EVENT'}
        </p>

        <form onSubmit={submit}>
          <h2 id="te-event-title" className="te-form-heading">
            {editItem ? 'EDIT EVENT' : 'NEW EVENT'}
          </h2>
          <input
            className={`te-name-input${nameErr ? ' error' : ''}`}
            placeholder="e.g., CyberDays"
            value={name}
            onChange={e => {
              setName(e.target.value)
              setNErr(false)
            }}
            autoFocus
          />

          {nameErr && (
            <p style={{ color:'#d9534f', fontSize:11, margin:'-10px 0 10px' }}>
              Event name is required.
            </p>
          )}

          <div className="te-duration-row">
            <div>
              <div className="te-duration-label">How many days?</div>

              <div className="te-duration-sub">
                {formatDate(start)} - {formatDate(addDays(start, duration - 1))}
              </div>
            </div>

            <div className="te-duration-ctrl">
              <button
                type="button"
                className="te-duration-btn"
                onClick={() => setDur(d => Math.max(1, d-1))}
              >
                -
              </button>

              <span className="te-duration-num">{duration}</span>

              <button
                type="button"
                className="te-duration-btn"
                onClick={() => setDur(d => d+1)}
              >
                +
              </button>
            </div>
          </div>

          <p style={{ fontSize:12, color:'#8fa0b0', margin:'0 0 6px' }}>
            Tap a day to set when the event starts
          </p>

          <Calendar selected={start} onChange={setStart} />

          <div className="te-category-row">
            <div className="te-category-cb" />
            <span className="te-category-label">Category:</span>

            <select
              className="te-category-select"
              value={category}
              onChange={e => setCat(e.target.value)}
            >
              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>

            <span style={{ color:'#c0d4e8', fontSize:14 }}>›</span>
          </div>

          <div className="te-form-actions skwela-modal-actions">
            <button type="submit" className="te-btn-submit">
              {editItem ? 'Save Changes' : 'Add Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================
   ADD ITEM MODAL
   ============================================================ */

export function AddItemModal({ onClose, onAdd }) {
  const [modal, setModal] = useState('choose')

  if (modal === 'choose') {
    return (
      <ChooseTypeSheet
        onClose={onClose}
        onChoose={setModal}
      />
    )
  }

  if (modal === 'task') {
    return (
      <TaskFormModal
        onClose={onClose}
        onAdd={onAdd}
      />
    )
  }

  return (
    <EventFormModal
      onClose={onClose}
      onAdd={onAdd}
    />
  )
}

/* ============================================================
   REPEAT FORM MODAL
   ============================================================ */

function RepeatFormModal({ onClose, onAdd, editItem }) {
  const [name, setName] = useState(editItem?.name || '')
  const [days, setDays] = useState(editItem?.days || [])
  const [time, setTime] = useState(editItem?.time || '08:00')
  const [nameErr, setNE] = useState(false)

  function toggleDay(i) {
    setDays(d =>
      d.includes(i)
        ? d.filter(x => x !== i)
        : [...d, i].sort((a,b) => a-b)
    )
  }

  function preset(p) {
    if (p === 'Weekdays') setDays([1,2,3,4,5])
    if (p === 'Weekends') setDays([0,6])
    if (p === 'Every day') setDays([0,1,2,3,4,5,6])
  }

  function submit(e) {
    e.preventDefault()

    if (!name.trim()) {
      setNE(true)
      return
    }

    onAdd({
      id: editItem?.id || Date.now(),
      name: name.trim(),
      days,
      time,
      createdAt: editItem?.createdAt || new Date().toISOString(),
    })
  }

  function nextFire() {
    if (!days.length) return null

    const today = new Date()
    today.setHours(0,0,0,0)

    const [h, m] = time.split(':').map(Number)
    const now = new Date()

    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(today)
      candidate.setDate(today.getDate() + offset)

      if (!days.includes(candidate.getDay())) continue

      if (offset === 0) {
        const fireTime = new Date(today)
        fireTime.setHours(h, m, 0, 0)

        if (now >= fireTime) continue
      }

      return `${MONTHS_SHORT[candidate.getMonth()]} ${candidate.getDate()} at ${formatTime(time)}`
    }

    return null
  }

  const nf = nextFire()

  return (
    <div
      className="te-overlay skwela-modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="te-modal te-modal-scroll skwela-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="te-repeat-title"
      >
        <ModalCloseButton onClick={onClose} />
        <p id="te-repeat-title" className="te-form-title">
          {editItem ? 'EDIT REPEATING REMINDER' : 'NEW REPEATING REMINDER'}
        </p>

        <form onSubmit={submit}>
          <input
            className={`te-name-input${nameErr ? ' error' : ''}`}
            placeholder="e.g., Wash clothes"
            value={name}
            onChange={e => {
              setName(e.target.value)
              setNE(false)
            }}
            autoFocus
          />

          {nameErr && (
            <p style={{ color:'#d9534f', fontSize:11, margin:'-10px 0 10px' }}>
              Name is required.
            </p>
          )}

          <p style={{
            fontSize:12,
            fontWeight:600,
            color:'#42566a',
            margin:'0 0 8px'
          }}>
            Repeat on
          </p>

          <div className="te-preset-row">
            {['Weekdays','Weekends','Every day'].map(p => (
              <button
                key={p}
                type="button"
                className={`te-preset-chip${
                  (
                    (p === 'Weekdays' && JSON.stringify(days) === JSON.stringify([1,2,3,4,5])) ||
                    (p === 'Weekends' && JSON.stringify(days) === JSON.stringify([0,6])) ||
                    (p === 'Every day' && days.length === 7)
                  ) ? ' active' : ''
                }`}
                onClick={() => preset(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="te-days-row">
            {['S','M','T','W','T','F','S'].map((d,i) => (
              <button
                key={i}
                type="button"
                className={`te-day-chip${days.includes(i) ? ' active' : ''}`}
                onClick={() => toggleDay(i)}
                title={DOW_LABELS[i]}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="te-time-row">
            <span className="te-time-icon skwela-modal-inline-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
            </span>

            <div className="te-time-label">
              <strong>Time</strong>
              <span>When this reminder fires</span>
            </div>

            <input
              type="time"
              className="te-time-input"
              value={time}
              onChange={e => setTime(e.target.value)}
            />
          </div>

          {nf && (
            <div className="te-next-fire">
              <span className="skwela-modal-inline-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </span>
              Next fire: <strong>{nf}</strong>
            </div>
          )}

          <div className="te-form-actions skwela-modal-actions">
            <button type="submit" className="te-btn-submit">
              {editItem ? 'Save Changes' : 'Add Reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================
   CHECKLIST ITEM MODAL
   ============================================================ */

function ChecklistModal({ onClose, onAdd }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState(false)

  function submit(e) {
    e.preventDefault()

    if (!name.trim()) {
      setErr(true)
      return
    }

    onAdd({
      id: Date.now(),
      name: name.trim(),
      done: false,
      createdAt: new Date().toISOString()
    })
  }

  return (
    <div
      className="te-overlay skwela-modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="te-modal skwela-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="te-checklist-title"
      >
        <ModalCloseButton onClick={onClose} />
        <p id="te-checklist-title" className="te-form-title">
          NEW CHECKLIST ITEM
        </p>

        <p style={{ fontSize:12, color:'#8fa0b0', margin:'0 0 14px' }}>
          Something quick you don't want to forget
        </p>

        <form onSubmit={submit}>
          <input
            className={`te-name-input${err ? ' error' : ''}`}
            placeholder="e.g., Bring project materials"
            value={name}
            onChange={e => {
              setName(e.target.value)
              setErr(false)
            }}
            autoFocus
          />

          {err && (
            <p style={{ color:'#d9534f', fontSize:11, margin:'-10px 0 10px' }}>
              Item text is required.
            </p>
          )}

          <div className="te-form-actions skwela-modal-actions">
            <button type="submit" className="te-btn-submit">
              Add Item
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================
   ITEM DETAIL MODAL
   ============================================================ */

function ItemDetailModal({ item, onClose, onEdit, onDelete, onToggle }) {
  const b = getBadge(item)

  return (
    <div
      className="te-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="te-modal">
        <div style={{
          display:'flex',
          alignItems:'flex-start',
          justifyContent:'space-between',
          marginBottom:16
        }}>
          <div>
            <p style={{
              fontSize:11,
              color:'#8fa0b0',
              margin:'0 0 4px',
              textTransform:'uppercase',
              letterSpacing:'0.5px'
            }}>
              {item.type === 'event' ? 'Event' : 'Task'} · {item.category || 'General'}
            </p>

            <h3 style={{
              fontSize:18,
              fontWeight:700,
              color:'#1d3547',
              margin:0
            }}>
              {item.name}
            </h3>
          </div>

          {b && (
            <span className={`te-item-badge ${b.cls}`}>
              {b.text}
            </span>
          )}
        </div>

        <div className="te-detail-rows">
          <div className="te-detail-row">
            <span>📅</span>

            <div>
              <strong>Due date</strong>
              <span>{item.due ? formatDate(item.due) : 'No due date'}</span>
            </div>
          </div>

          {item.type === 'event' && item.startDate && (
            <div className="te-detail-row">
              <span>📆</span>

              <div>
                <strong>Event span</strong>

                <span>
                  {formatDate(item.startDate)} → {formatDate(item.due)}
                  &nbsp;({item.duration} day{item.duration !== 1 ? 's' : ''})
                </span>
              </div>
            </div>
          )}

          {item.remindTime && (
            <div className="te-detail-row">
              <span>🔔</span>

              <div>
                <strong>Reminder</strong>

                <span>
                  {formatTime(item.remindTime)}
                  {item.remindBefore ? ' · also 1 day before' : ''}
                </span>
              </div>
            </div>
          )}

          <div className="te-detail-row">
            <span>📊</span>

            <div>
              <strong>Status</strong>

              <span>
                {item.done
                  ? item.completedAt
                    ? `Completed on ${new Date(item.completedAt).toLocaleDateString()}`
                    : 'Completed'
                  : 'Pending'}
              </span>
            </div>
          </div>

          <div className="te-detail-row">
            <span>🕐</span>

            <div>
              <strong>Created</strong>

              <span>
                {item.createdAt
                  ? new Date(item.createdAt).toLocaleDateString('en-PH', {
                      year:'numeric',
                      month:'short',
                      day:'numeric'
                    })
                  : 'Unknown'}
              </span>
            </div>
          </div>
        </div>

        <div className="te-form-actions" style={{ marginTop:20 }}>
          <button
            type="button"
            className="te-btn-cancel"
            onClick={onClose}
          >
            Close
          </button>

          <button
            type="button"
            className="te-btn-submit"
            style={{ background: item.done ? '#6c757d' : '#087bc4' }}
            onClick={() => {
              onToggle(item.id)
              onClose()
            }}
          >
            {item.done ? '↩ Mark Pending' : '✓ Mark Done'}
          </button>

          <button
            type="button"
            className="te-btn-submit"
            style={{ background:'#f5a623' }}
            onClick={() => {
              onEdit(item)
              onClose()
            }}
          >
            ✎ Edit
          </button>

          <button
            type="button"
            className="te-btn-submit"
            style={{ background:'#d9534f' }}
            onClick={() => {
              onDelete(item.id)
              onClose()
            }}
          >
            🗑 Delete
          </button>
        </div>
      </div>
    </div>
  )
}

/* ============================================================
   GOOGLE CLASSROOM ASSIGNMENT CARD
   ============================================================ */

function GoogleClassroomAssignmentCard({ entry }) {
  const assignment = entry.assignment || {}
  const dueISO = getClassroomDueDate(assignment)
  const dueTime = getClassroomDueTime(assignment)

  const badge = getBadge({
    due: dueISO,
    done: false
  })

  return (
    <div
      className="te-item-card"
      style={{
        cursor:'default',
        marginBottom:10
      }}
    >
      <div style={{
        width:36,
        height:36,
        borderRadius:10,
        background:'#e8f5ed',
        display:'flex',
        alignItems:'center',
        justifyContent:'center',
        flexShrink:0,
        fontSize:18
      }}>
        📚
      </div>

      <div className="te-item-body">
        <p className="te-item-name">
          {assignment.title || 'Untitled assignment'}
        </p>

        <p className="te-item-meta">
          {entry.courseName || 'Google Classroom'}
          {' · '}
          {dueISO
            ? `${formatDate(dueISO)}${dueTime ? ` · ${dueTime}` : ''}`
            : 'No due date'}
        </p>

        <p style={{
          fontSize:11,
          color:'#0f9d58',
          margin:'4px 0 0'
        }}>
          {entry.submissionStatus || 'UNFINISHED'}
          {' · Google Classroom'}
        </p>
      </div>

      {badge && (
        <span className={`te-item-badge ${badge.cls}`}>
          {badge.text}
        </span>
      )}
    </div>
  )
}

/* ============================================================
   MAIN PAGE
   ============================================================ */


function TasksEventsSkeleton() {
  return (
    <div className="te-page te-skeleton-page skwela-skeleton" aria-busy="true" aria-label="Loading tasks and events">
      <style>{`
        .te-skeleton-page .te-skel-line { height: 12px; margin: 8px 0; border-radius: 20px; }
        .te-skeleton-page .te-skel-title { height: 25px; width: min(340px, 72%); margin-bottom: 12px; }
        .te-skeleton-page .te-skel-subtitle { height: 12px; width: min(230px, 55%); }
        .te-skeleton-page .te-skel-icon { width: 42px; height: 42px; border-radius: 13px; flex: 0 0 auto; }
        .te-skeleton-page .te-skel-hero { display:flex; justify-content:space-between; align-items:center; gap:20px; padding:24px; border-radius:20px; margin-bottom:20px; background:var(--skwela-skeleton-surface); }
        .te-skeleton-page .te-skel-actions { display:flex; gap:10px; }
        .te-skeleton-page .te-skel-action { width:42px; height:42px; border-radius:12px; }
        .te-skeleton-page .te-skel-controls { display:grid; grid-template-columns:minmax(0,1fr) minmax(220px,.42fr); gap:18px; align-items:stretch; margin-bottom:20px; }
        .te-skeleton-page .te-skel-tabs { display:flex; flex-wrap:wrap; gap:9px; align-content:start; }
        .te-skeleton-page .te-skel-tab { height:40px; width:105px; border-radius:12px; }
        .te-skeleton-page .te-skel-stat { min-height:130px; border-radius:18px; padding:18px; display:flex; align-items:center; gap:16px; background:var(--skwela-skeleton-surface); }
        .te-skeleton-page .te-skel-stat-copy { flex:1; }
        .te-skeleton-page .te-skel-stat-copy .te-skel-line:first-child { width:42%; }
        .te-skeleton-page .te-skel-stat-copy .te-skel-line:nth-child(2) { width:25%; height:26px; }
        .te-skeleton-page .te-skel-stat-copy .te-skel-line:nth-child(3) { width:65%; }
        .te-skeleton-page .te-skel-section { padding:20px; border-radius:18px; background:var(--skwela-skeleton-surface); }
        .te-skeleton-page .te-skel-section-head { display:flex; justify-content:space-between; align-items:center; gap:14px; margin-bottom:18px; }
        .te-skeleton-page .te-skel-card { display:flex; align-items:center; gap:14px; padding:15px; margin-top:12px; border:1px solid var(--skwela-skeleton-border); border-radius:14px; }
        .te-skeleton-page .te-skel-card-copy { flex:1; min-width:0; }
        .te-skeleton-page .te-skel-card-copy .te-skel-line:first-child { width:58%; }
        .te-skeleton-page .te-skel-card-copy .te-skel-line:last-child { width:34%; }
        .te-skeleton-page .te-skel-pill { width:64px; height:25px; border-radius:20px; }
        @media (max-width:700px) {
          .te-skeleton-page .te-skel-hero { padding:18px; }
          .te-skeleton-page .te-skel-controls { grid-template-columns:1fr; }
          .te-skeleton-page .te-skel-stat { min-height:105px; }
          .te-skeleton-page .te-skel-tab { width:calc(50% - 5px); }
          .te-skeleton-page .te-skel-section { padding:14px; }
        }
      `}</style>

      <div className="te-skel-hero">
        <div style={{ flex:1 }}>
          <div className="te-skel-block te-skel-title" />
          <div className="te-skel-block te-skel-subtitle" />
        </div>
        <div className="te-skel-actions">
          <div className="te-skel-block te-skel-action" />
          <div className="te-skel-block te-skel-action" />
        </div>
      </div>

      <div className="te-skel-controls">
        <div className="te-skel-tabs">
          {[0,1,2,3].map(item => <div key={item} className="te-skel-block te-skel-tab" />)}
        </div>
        <div className="te-skel-stat">
          <div className="te-skel-block te-skel-icon" />
          <div className="te-skel-stat-copy">
            <div className="te-skel-block te-skel-line" />
            <div className="te-skel-block te-skel-line" />
            <div className="te-skel-block te-skel-line" />
          </div>
        </div>
      </div>

      <section className="te-skel-section">
        <div className="te-skel-section-head">
          <div className="te-skel-block te-skel-line" style={{ width:150 }} />
          <div className="te-skel-block te-skel-line" style={{ width:90 }} />
        </div>
        {[0,1,2].map(item => (
          <div className="te-skel-card" key={item}>
            <div className="te-skel-block te-skel-icon" />
            <div className="te-skel-card-copy">
              <div className="te-skel-block te-skel-line" />
              <div className="te-skel-block te-skel-line" />
            </div>
            <div className="te-skel-block te-skel-pill" />
          </div>
        ))}
      </section>
    </div>
  )
}

export default function TasksEvents({
  isActive = true,
  accountId: suppliedAccountId = null,
}) {
  const feedback = useFeedback()

  const showToast = useCallback((msg, type = 'success') => {
    if (type === 'error') feedback.error(msg)
    else if (type === 'warning') feedback.warning(msg)
    else if (type === 'info') feedback.info(msg)
    else feedback.success(msg)
  }, [feedback])

  const [tab, setTab] = useState('pending')

  /* ------------------------------------------------------------
     ACCOUNT IDENTITY AND LOADING
     ------------------------------------------------------------ */

  const [initialAccountData] = useState(() => {
    if (suppliedAccountId === null || suppliedAccountId === undefined) {
      return null
    }

    const id = String(suppliedAccountId)
    const savedItems = loadUserData(id, 'te_items', [])
    const savedRepeats = loadUserData(id, 'te_repeats', [])
    const savedChecklist = loadUserData(id, 'te_checklist', [])

    return {
      userId: id,
      items: Array.isArray(savedItems) ? savedItems : [],
      repeats: Array.isArray(savedRepeats) ? savedRepeats : [],
      checklist: Array.isArray(savedChecklist) ? savedChecklist : [],
      skipClassroomWarning: id.startsWith('guest-')
        ? false
        : loadUserData(id, 'te_skip_classroom_warning', false),
    }
  })

  const [userId, setUserId] = useState(initialAccountData?.userId ?? null)
  const [accountLoading, setAccountLoading] = useState(!initialAccountData)
  const [accountError, setAccountError] = useState('')

  const isGuest = Boolean(userId?.startsWith('guest-'))

  const [items, setItems] = useState(initialAccountData?.items ?? [])
  const [repeats, setRepeats] = useState(initialAccountData?.repeats ?? [])
  const [clItems, setClItems] = useState(initialAccountData?.checklist ?? [])
  const [skipClassroomWarning, setSkipClassroomWarning] = useState(
    initialAccountData?.skipClassroomWarning ?? false
  )

  /* ------------------------------------------------------------
     INITIALIZE REGISTERED OR GUEST ACCOUNT
     ------------------------------------------------------------ */

  useEffect(() => {
    if (initialAccountData) return undefined

    let active = true

    async function initializeAccount() {
      setAccountLoading(true)
      setAccountError('')

      try {
        const isGuestSession =
          localStorage.getItem('skwela_guest_session') === 'true' &&
          !localStorage.getItem('skwela_token')

        let accountId

        if (isGuestSession) {
          accountId = localStorage.getItem('skwela_guest_id')

          if (!accountId) {
            accountId = `guest-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`

            localStorage.setItem('skwela_guest_id', accountId)
          }

          accountId = String(accountId)
        } else {
          const profile = await getUserProfile()
          const currentUserId = profile?.user?.id

          if (
            currentUserId === null ||
            currentUserId === undefined ||
            currentUserId === ''
          ) {
            throw new Error('Unable to identify the logged-in account.')
          }

          accountId = String(currentUserId)
        }

        const savedItems = loadUserData(accountId, 'te_items', [])
        const savedRepeats = loadUserData(accountId, 'te_repeats', [])
        const savedChecklist = loadUserData(accountId, 'te_checklist', [])

        const savedWarningPreference = isGuestSession
          ? false
          : loadUserData(
              accountId,
              'te_skip_classroom_warning',
              false
            )

        if (!active) return

        setItems(Array.isArray(savedItems) ? savedItems : [])
        setRepeats(Array.isArray(savedRepeats) ? savedRepeats : [])
        setClItems(Array.isArray(savedChecklist) ? savedChecklist : [])
        setSkipClassroomWarning(Boolean(savedWarningPreference))

        setUserId(accountId)
      } catch (error) {
        console.error('Account initialization failed:', error)

        if (active) {
          setAccountError(
            error.message || 'Unable to load your account data.'
          )
        }
      } finally {
        if (active) {
          setAccountLoading(false)
        }
      }
    }

    initializeAccount()

    return () => {
      active = false
    }
  }, [initialAccountData])

  useEffect(() => {
    if (!isActive || !userId) return

    const savedItems = loadUserData(userId, 'te_items', [])
    const savedRepeats = loadUserData(userId, 'te_repeats', [])
    const savedChecklist = loadUserData(userId, 'te_checklist', [])
    const savedWarningPreference = isGuest
      ? false
      : loadUserData(userId, 'te_skip_classroom_warning', false)

    setItems(Array.isArray(savedItems) ? savedItems : [])
    setRepeats(Array.isArray(savedRepeats) ? savedRepeats : [])
    setClItems(Array.isArray(savedChecklist) ? savedChecklist : [])
    setSkipClassroomWarning(Boolean(savedWarningPreference))
  }, [isActive, userId, isGuest])

  /* ------------------------------------------------------------
     GOOGLE CLASSROOM STATES
     ------------------------------------------------------------ */

  const [classroomConnectOpen, setClassroomConnectOpen] = useState(false)
  const [classroomConnected, setClassroomConnected] = useState(false)
  const [classroomEmail, setClassroomEmail] = useState('')
  const [classroomAssignments, setClassroomAssignments] = useState([])
  const [classroomLoading, setClassroomLoading] = useState(false)
  const [classroomError, setClassroomError] = useState('')
  const classroomLoadRef = useRef(null)

  /* ------------------------------------------------------------
     ACCOUNT-SPECIFIC STORAGE
     ------------------------------------------------------------ */

  function persistCollection(key, next) {
    if (!userId) {
      feedback.error('Your account is still loading. Please try again.')
      return false
    }

    try {
      saveUserData(userId, key, next)
      return true
    } catch (error) {
      console.error(`Unable to save ${key}:`, error)
      feedback.error(error.message || 'Could not save your changes.')
      return false
    }
  }

  function saveClassroomWarningPreference(value) {
    if (!userId || isGuest) return false

    try {
      saveUserData(userId, 'te_skip_classroom_warning', value)
      setSkipClassroomWarning(value)
      return true
    } catch (error) {
      console.error('Unable to save Classroom preference:', error)
      feedback.error('Unable to save your preference.')
      return false
    }
  }

  /* ------------------------------------------------------------
     GOOGLE CLASSROOM API FUNCTIONS
     ------------------------------------------------------------ */

  const loadClassroomData = useCallback(() => {
    if (!userId || isGuest) {
      setClassroomConnected(false)
      setClassroomEmail('')
      setClassroomAssignments([])
      setClassroomError('')
      setClassroomLoading(false)
      return Promise.resolve(false)
    }

    if (classroomLoadRef.current) {
      return classroomLoadRef.current
    }

    const request = (async () => {
      setClassroomLoading(true)
      setClassroomError('')

      try {
        const status = await apiRequest('/api/GoogleClassroom/status')

        setClassroomConnected(Boolean(status.connected))
        setClassroomEmail(status.connection?.googleEmail || '')

        if (!status.connected) {
          setClassroomAssignments([])
          return false
        }

        const data = await apiRequest('/api/GoogleClassroom/assignments')

        setClassroomAssignments(
          Array.isArray(data.assignments)
            ? data.assignments
            : []
        )

        return true
      } catch (error) {
        setClassroomError(
          error.message || 'Unable to load Google Classroom.'
        )

        return false
      } finally {
        setClassroomLoading(false)

        if (classroomLoadRef.current === request) {
          classroomLoadRef.current = null
        }
      }
    })()

    classroomLoadRef.current = request
    return request
  }, [userId, isGuest])

  /* ------------------------------------------------------------
     AUTOMATIC GOOGLE CLASSROOM REFRESH
     ------------------------------------------------------------ */

  useEffect(() => {
    if (!isActive || !userId || isGuest) return

    const refreshInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadClassroomData()
      }
    }, 180000)

    return () => {
      clearInterval(refreshInterval)
    }
  }, [isActive, userId, isGuest, loadClassroomData])

  /* ------------------------------------------------------------
     GOOGLE CLASSROOM CONNECTION
     ------------------------------------------------------------ */

  async function startGoogleClassroomConnection() {
    if (isGuest) {
      showToast(
        'Google Classroom connection requires a registered account.',
        'info'
      )
      return
    }

    if (!userId) {
      showToast('Your account is still loading.', 'warning')
      return
    }

    try {
      setClassroomLoading(true)
      setClassroomError('')
      feedback.loading('Starting Google Classroom connection...')

      const data = await apiRequest('/api/GoogleClassroom/connect')

      if (!data.authorizationUrl) {
        throw new Error('Google authorization URL was not returned.')
      }

      if (skipClassroomWarning) {
        saveUserData(userId, 'te_skip_classroom_warning', true)
      }

      window.location.href = data.authorizationUrl
    } catch (error) {
      setClassroomError(
        error.message || 'Unable to connect Google Classroom.'
      )

      setClassroomLoading(false)

      showToast(
        error.message || 'Google Classroom connection failed.',
        'error'
      )
    }
  }

  function connectClassroom() {
    if (isGuest) {
      showToast(
        'Google Classroom is available to registered accounts only.',
        'info'
      )
      return
    }

    if (!userId) return

    if (classroomConnected) {
      loadClassroomData()
      return
    }

    if (skipClassroomWarning) {
      startGoogleClassroomConnection()
      return
    }

    setClassroomConnectOpen(true)
  }

  /* ------------------------------------------------------------
     CHECK GOOGLE CLASSROOM AFTER PAGE LOAD OR OAUTH REDIRECT
     ------------------------------------------------------------ */

  useEffect(() => {
    if (!userId || isGuest) return

    const params = new URLSearchParams(window.location.search)
    const result = params.get('googleClassroom')

    if (result) {
      params.delete('googleClassroom')

      const remainingQuery = params.toString()

      const newUrl =
        window.location.pathname +
        (remainingQuery ? `?${remainingQuery}` : '') +
        window.location.hash

      window.history.replaceState(
        {},
        document.title,
        newUrl
      )

      if (result === 'connected') {
        showToast('Google Classroom connected successfully!')
      } else if (result === 'denied') {
        setClassroomError(
          'Google Classroom connection was cancelled.'
        )

        showToast(
          'Google Classroom connection was cancelled.',
          'warning'
        )
      } else if (result === 'error') {
        setClassroomError(
          'Google Classroom connection failed. Please try again.'
        )

        showToast(
          'Google Classroom connection failed. Please try again.',
          'error'
        )
      }
    }

    loadClassroomData()
  }, [userId, isGuest, loadClassroomData, showToast])

  /* ------------------------------------------------------------
     MANUAL TASK ITEMS
     ------------------------------------------------------------ */

  function addItem(item) {
    if (!userId) return

    const idx = items.findIndex(entry => entry.id === item.id)

    const next = idx >= 0
      ? items.map(entry => entry.id === item.id ? item : entry)
      : [...items, item]

    if (!persistCollection('te_items', next)) return

    setItems(next)
    setModal(null)
    setEdit(null)

    showToast('Task saved!')
  }

  function toggleItem(id) {
    if (!userId) return

    const next = items.map(item =>
      item.id === id
        ? {
            ...item,
            done: !item.done,
            completedAt: !item.done
              ? new Date().toISOString()
              : undefined
          }
        : item
    )

    if (persistCollection('te_items', next)) {
      setItems(next)
    }
  }

  async function deleteItem(id) {
    if (!userId) return

    const item = items.find(entry => entry.id === id)
    if (!item) return

    const confirmed = await feedback.confirm({
      title: 'Delete this item?',
      message: `"${item.name}" will be permanently removed.`,
      confirmLabel: 'Delete',
      danger: true,
    })

    if (!confirmed) return

    const next = items.filter(entry => entry.id !== id)

    if (!persistCollection('te_items', next)) return

    setItems(next)
    feedback.success('The item has been deleted.')
  }

  function restoreItem(id) {
    if (!userId) return

    const next = items.map(item =>
      item.id === id
        ? { ...item, done: false, completedAt: undefined }
        : item
    )

    if (!persistCollection('te_items', next)) return

    setItems(next)
    showToast('Task restored to Pending.')
  }

  async function clearHistory() {
    if (!userId) return

    const confirmed = await feedback.confirm({
      title: 'Clear completed history?',
      message: 'All completed tasks will be permanently removed.',
      confirmLabel: 'Clear history',
      danger: true,
    })

    if (!confirmed) return

    const next = items.filter(item => !item.done)

    if (!persistCollection('te_items', next)) return

    setItems(next)
    showToast('History cleared.')
  }

  /* ------------------------------------------------------------
     REPEATING REMINDERS
     ------------------------------------------------------------ */

  function addRepeat(r) {
    if (!userId) return

    const idx = repeats.findIndex(item => item.id === r.id)

    const next = idx >= 0
      ? repeats.map(item => item.id === r.id ? r : item)
      : [...repeats, r]

    if (!persistCollection('te_repeats', next)) return

    setRepeats(next)
    setModal(null)
    setEdit(null)

    showToast('Reminder saved!')
  }

  async function deleteRepeat(id) {
    if (!userId) return

    const reminder = repeats.find(item => item.id === id)
    if (!reminder) return

    const confirmed = await feedback.confirm({
      title: 'Delete reminder?',
      message: `"${reminder.name}" will be permanently removed.`,
      confirmLabel: 'Delete reminder',
      danger: true,
    })

    if (!confirmed) return

    const next = repeats.filter(item => item.id !== id)

    if (!persistCollection('te_repeats', next)) return

    setRepeats(next)
    feedback.success('The reminder has been deleted.')
  }

  /* ------------------------------------------------------------
     CHECKLIST
     ------------------------------------------------------------ */

  function addClItem(item) {
    if (!userId) return

    const next = [...clItems, item]

    if (!persistCollection('te_checklist', next)) return

    setClItems(next)
    setModal(null)

    showToast('Item added!')
  }

  function toggleCl(id) {
    if (!userId) return

    const next = clItems.map(item =>
      item.id === id
        ? { ...item, done: !item.done }
        : item
    )

    if (persistCollection('te_checklist', next)) {
      setClItems(next)
    }
  }

  async function deleteCl(id) {
    if (!userId) return

    const item = clItems.find(entry => entry.id === id)
    if (!item) return

    const confirmed = await feedback.confirm({
      title: 'Remove checklist item?',
      message: `"${item.name}" will be removed from your checklist.`,
      confirmLabel: 'Remove item',
      danger: true,
    })

    if (!confirmed) return

    const next = clItems.filter(item => item.id !== id)

    if (!persistCollection('te_checklist', next)) return

    setClItems(next)
    feedback.success('The checklist item has been removed.')
  }

  async function clearChecklist() {
    if (!userId) return

    const confirmed = await feedback.confirm({
      title: 'Clear your checklist?',
      message: 'All checklist items will be permanently removed.',
      confirmLabel: 'Clear checklist',
      danger: true,
    })

    if (!confirmed) return

    if (!persistCollection('te_checklist', [])) return

    setClItems([])
    showToast('Checklist cleared.')
  }

  async function clearDoneChecklist() {
    if (!userId) return

    const doneCount = clItems.filter(item => item.done).length

    const confirmed = await feedback.confirm({
      title: 'Remove completed items?',
      message: `${doneCount} completed checklist item${doneCount === 1 ? '' : 's'} will be removed.`,
      confirmLabel: 'Remove completed',
      danger: true,
    })

    if (!confirmed) return

    const next = clItems.filter(item => !item.done)

    if (!persistCollection('te_checklist', next)) return

    setClItems(next)
    showToast('Completed items removed.')
  }

  /* ------------------------------------------------------------
     MODALS
     ------------------------------------------------------------ */

  const [modal, setModal] = useState(null)
  const [editTarget, setEdit] = useState(null)

  function openEdit(item) {
    setEdit(item)
    setModal(item.type === 'event' ? 'event' : 'task')
  }

  function openEditRepeat(r) {
    setEdit(r)
    setModal('repeat')
  }

  function fabClick() {
    if (!userId) return

    if (tab === 'pending') {
      setEdit(null)
      setModal('choose')
    }

    if (tab === 'repeats') {
      setEdit(null)
      setModal('repeat')
    }

    if (tab === 'checklist') {
      setModal('checklist')
    }

    if (tab === 'history') {
      clearHistory()
    }
  }

  /* ------------------------------------------------------------
     DERIVED DATA
     ------------------------------------------------------------ */

  const pending = items.filter(i => !i.done)

  const history = items
    .filter(i => i.done)
    .sort((a,b) =>
      (b.completedAt || '').localeCompare(a.completedAt || '')
    )

  const classroomPendingCount = isGuest ? 0 : classroomAssignments.length
  const totalPendingCount = pending.length + classroomPendingCount

  const groups = groupBy(
    pending,
    i => i.category || 'General'
  )

  const histGrps = groupBy(
    history,
    i => i.completedAt?.split('T')[0] || 'Unknown'
  )

  const TAB_DATA = {
    pending: {
      label:'Pending',
      icon:'',
      count:totalPendingCount,
      sub:`${history.length} task completed`
    },

    repeats: {
      label:'Repeats',
      icon:'↻ ',
      count:repeats.length,
      sub:`${repeats.length} repeating reminders`
    },

    history: {
      label:'History',
      icon:'◷ ',
      count:history.length,
      sub:`${history.length} task completed`
    },

    checklist: {
      label:'Checklist',
      icon:'☰ ',
      count:clItems.length,
      sub:`${clItems.filter(i => i.done).length}/${clItems.length} done`
    },
  }

  const cur = TAB_DATA[tab]

  /* ------------------------------------------------------------
     REMINDER CHECK
     ------------------------------------------------------------ */

  useEffect(() => {
    if (!userId) return

    let setup = {}

    try {
      setup = isGuest
        ? JSON.parse(localStorage.getItem('skwela_setup_guest') || '{}')
        : loadUserData(userId, 'setup', {})
    } catch {
      setup = {}
    }

    if (setup?.notifications === false) return

    const now = new Date()
    const todayStr = todayISO()
    const tomorrowStr = addDays(todayStr, 1)
    const alerts = []

    items
      .filter(i => !i.done)
      .forEach(item => {
        if (item.remindBefore && item.due === tomorrowStr) {
          alerts.push(`"${item.name}" is due tomorrow!`)
        }

        if (item.due === todayStr) {
          alerts.push(`"${item.name}" is due today!`)
        }
      })

    if (alerts.length) {
      setTimeout(() => {
        showToast(
          `${alerts[0]}${alerts.length > 1 ? ` (+${alerts.length-1} more)` : ''}`,
          'warning'
        )
      }, 800)
    }

    const h = now.getHours()
    const m = now.getMinutes()
    const todayDow = now.getDay()

    repeats.forEach(r => {
      if (r.days?.includes(todayDow)) {
        const [rh, rm] = r.time.split(':').map(Number)
        const diff = (rh*60+rm) - (h*60+m)

        if (diff >= 0 && diff <= 2) {
          setTimeout(
            () => showToast(`Reminder: ${r.name}`, 'info'),
            diff * 60000
          )
        }
      }
    })
  }, [userId, isGuest])

  /* ============================================================
     ACCOUNT LOADING AND ERROR STATES
     ============================================================ */

  if (accountLoading) {
    return <TasksEventsSkeleton />
  }

  if (accountError || !userId) {
    return (
      <div className="te-page">
        <div className="te-empty">
          <div className="te-empty-icon">⚠️</div>
          <h3>Unable to load your account</h3>
          <p>{accountError || 'Your account could not be identified.'}</p>

          <button
            type="button"
            className="te-btn-submit"
            onClick={() => window.location.reload()}
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  /* ============================================================
     RENDER
     ============================================================ */

  return (
    <div className="te-page">

      {/* HERO */}

      <div className="te-hero">
        <div className="te-hero-top">
          <div className="te-hero-title">
            <h2>Tasks &amp; Deadline Reminders</h2>
            <p>Stay on track, achieve more. ✨</p>
          </div>

          <div className="te-hero-actions">
            {!isGuest && (
              <>
                <button
                  className="te-hero-btn"
                  type="button"
                  title="Sync data"
                  aria-label="Sync data"
                  disabled={classroomLoading}
                  onClick={async () => {
                    feedback.loading('Syncing Google Classroom assignments…')

                    const connected = await loadClassroomData()

                    showToast(
                      connected
                        ? 'Google Classroom assignments synced!'
                        : 'Unable to sync Google Classroom.',
                      connected ? 'success' : 'error'
                    )
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M20 7V3m0 0h-4m4 0-3.2 3.2A8 8 0 0 0 4 9m0 8v4m0 0h4m-4 0 3.2-3.2A8 8 0 0 0 20 15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                <button
                  className="te-hero-btn te-classroom-btn"
                  type="button"
                  onClick={connectClassroom}
                  title={
                    classroomConnected
                      ? 'Refresh Google Classroom'
                      : 'Google Classroom'
                  }
                  aria-label="Connect Google Classroom"
                  disabled={classroomLoading}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="18" rx="3" fill="#0f9d58" />
                    <rect x="5" y="6" width="14" height="12" rx="1.5" fill="#fff" />
                    <circle cx="9" cy="10" r="1.7" fill="#fbbc04" />
                    <circle cx="15" cy="10" r="1.7" fill="#4285f4" />
                    <path
                      d="M6.7 15c.2-1.6 1-2.4 2.3-2.4s2.1.8 2.3 2.4M12.7 15c.2-1.6 1-2.4 2.3-2.4s2.1.8 2.3 2.4"
                      fill="none"
                      stroke="#0f9d58"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M4 5V4.5A1.5 1.5 0 0 1 5.5 3H8"
                      fill="none"
                      stroke="#34a853"
                      strokeWidth="1.5"
                    />
                  </svg>
                </button>
              </>
            )}

            <button
              className="te-hero-btn"
              type="button"
              title="Settings"
              aria-label="Settings"
              onClick={() => showToast('Settings are not available yet.', 'info')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  d="M19.14 12.94a7.49 7.49 0 0 0 .06-.94 7.49 7.49 0 0 0-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.28 7.28 0 0 0-1.63-.94l-.36-2.54A.48.48 0 0 0 13.88 2h-3.76a.48.48 0 0 0-.49.41l-.36 2.54a7.28 7.28 0 0 0-1.63.94l-2.39-.96a.48.48 0 0 0-.61.22L2.72 8.47a.48.48 0 0 0 .12.64l2.03 1.58a6.9 6.9 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96a7.28 7.28 0 0 0 1.63.94l.36 2.54a.48.48 0 0 0 .49.41h3.76a.48.48 0 0 0 .49-.41l.36-2.54a7.28 7.28 0 0 0 1.63-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.48.48 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* CONTROLS */}

      <div className="te-controls">
        <div className="te-tabs">
          {['pending','repeats','history','checklist'].map(t => (
            <button
              key={t}
              className={`te-tab${tab === t ? ' active' : ''}`}
              onClick={() => setTab(t)}
            >
              {t === 'pending' ? (
                <svg
                  className="te-tab-calendar"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                >
                  <rect
                    x="2"
                    y="3"
                    width="12"
                    height="11"
                    rx="1.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M5 2v3M11 2v3M2 6h12M5 8h1M8 8h1M11 8h1M5 11h1M8 11h1"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
              ) : TAB_DATA[t].icon}

              {TAB_DATA[t].label}
            </button>
          ))}
        </div>

        <div className="te-stat-card">
          <img className="te-stat-mascot" src={owlImage} alt="" />

          <div className="te-stat-body">
            <p className="te-stat-label">
              {tab === 'pending' ? 'Task Remaining' : cur.label}
            </p>

            <p className="te-stat-num">{cur.count}</p>
            <p className="te-stat-sub">Keep it up! 🔥</p>

            <div className="te-stat-pill">
              <span>📊</span> {cur.sub}
            </div>
          </div>
        </div>
      </div>

      {/* PENDING TAB */}

      {tab === 'pending' && (
        pending.length === 0 && (isGuest || classroomAssignments.length === 0)
          ? (
            <div className="te-empty">
              <div className="te-empty-icon te-empty-smile" aria-hidden="true">
                <svg viewBox="0 0 64 36">
                  <path
                    d="M9 10c5 15 41 15 46 0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="m8 10-3-2m54 2 3-2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <h3>Your plate is clear!</h3>

              <p>
                You have no pending tasks.
                <br />
                Click the + button to add a new task and keep moving forward.
              </p>
            </div>
          )
          : (
            <>
              {!isGuest && (
                <div className="te-classroom-assignments">
                  <div className="te-group-header">
                    <div className="te-group-label">
                      <div className="te-group-icon">📁</div>
                      Google Classroom
                    </div>

                    <span className="te-group-next">
                      {classroomLoading
                        ? 'Syncing...'
                        : `${classroomAssignments.length} unfinished`}
                    </span>
                  </div>

                  {classroomConnected && classroomEmail && (
                    <p style={{
                      fontSize:12,
                      color:'#8fa0b0',
                      margin:'0 0 12px'
                    }}>
                      Connected: {classroomEmail}
                    </p>
                  )}

                  {classroomLoading && (
                    <p style={{
                      fontSize:13,
                      color:'#8fa0b0',
                      marginBottom:12
                    }}>
                      Loading Google Classroom assignments...
                    </p>
                  )}

                  {classroomError && (
                    <div style={{
                      padding:12,
                      marginBottom:12,
                      borderRadius:8,
                      background:'#fff0f0',
                      color:'#c0392b',
                      fontSize:13
                    }}>
                      {classroomError}
                    </div>
                  )}

                  {!classroomConnected && !classroomLoading && (
                    <div style={{
                      fontSize:13,
                      color:'#8fa0b0',
                      marginBottom:12
                    }}>
                      Connect your Google Classroom account to see your assignments.
                    </div>
                  )}

                  {classroomAssignments.map((entry, index) => (
                    <GoogleClassroomAssignmentCard
                      key={`${entry.courseId}-${entry.assignment?.id || index}`}
                      entry={entry}
                    />
                  ))}

                  {classroomConnected &&
                    !classroomLoading &&
                    classroomAssignments.length === 0 && (
                      <p style={{
                        fontSize:13,
                        color:'#8fa0b0',
                        marginBottom:12
                      }}>
                        No unfinished Google Classroom assignments.
                      </p>
                    )}
                </div>
              )}

              {pending.length > 0 && (
                <>
                  <p className="te-swipe-hint">
                    Drag a card right to mark done · left to cancel/delete · click to view details
                  </p>

                  {Object.entries(groups).map(([cat, catItems]) => (
                    <div key={cat}>
                      <div className="te-group-header">
                        <div className="te-group-label">
                          <div className="te-group-icon">📁</div>
                          {cat}
                        </div>

                        <span className="te-group-next">
                          {nextDueInGroup(catItems)
                            ? `Next: ${formatDate(nextDueInGroup(catItems))}`
                            : ''}
                        </span>
                      </div>

                      {catItems.map(item => {
                        const b = getBadge(item)

                        return (
                          <SwipeCard
                            key={item.id}
                            onDone={() => {
                              toggleItem(item.id)
                              showToast(`"${item.name}" marked done!`)
                            }}
                            onCancel={() => deleteItem(item.id)}
                          >
                            <div
                              className="te-item-card te-item-card--interactive"
                              onClick={() => setModal({
                                type:'detail',
                                item
                              })}
                            >
                              <button
                                className={`te-item-check${item.done ? ' done' : ''}`}
                                onClick={e => {
                                  e.stopPropagation()
                                  toggleItem(item.id)
                                  showToast(`"${item.name}" marked done!`)
                                }}
                              >
                                {item.done && '✓'}
                              </button>

                              <div className="te-item-body">
                                <p className={`te-item-name${item.done ? ' done' : ''}`}>
                                  {item.name}
                                </p>

                                <p className="te-item-meta">
                                  {item.type === 'event'
                                    ? `${formatDate(item.startDate)} → ${formatDate(item.due)} (${item.duration}d)`
                                    : item.due
                                      ? `${formatDate(item.due)} · ${item.remindTime ? formatTime(item.remindTime) : '8:00 AM'}`
                                      : 'No due date'}
                                </p>
                              </div>

                              {b && (
                                <span className={`te-item-badge ${b.cls}`}>
                                  {b.text}
                                </span>
                              )}

                              <button
                                className="te-item-delete"
                                onClick={e => {
                                  e.stopPropagation()
                                  deleteItem(item.id)
                                }}
                                title="Delete"
                              >
                                ×
                              </button>
                            </div>
                          </SwipeCard>
                        )
                      })}
                    </div>
                  ))}
                </>
              )}
            </>
          )
      )}

      {/* REPEATS TAB */}

      {tab === 'repeats' && (
        repeats.length === 0
          ? (
            <div className="te-empty">
              <div
                className="te-empty-icon"
                style={{
                  display:'flex',
                  alignItems:'center',
                  justifyContent:'center',
                  fontSize:28,
                  fontWeight:700
                }}
              >
                ↻
              </div>

              <h3>No repeating reminders</h3>

              <p>
                Set one up and it'll fire every week on the days you pick.
                <br />
                Click the + button to create one.
              </p>
            </div>
          )
          : (
            repeats.map(r => {
              const on = r.days.length
                ? r.days.map(d => DOW_LABELS[d]).join(', ')
                : 'No days set'

              return (
                <div
                  key={r.id}
                  className="te-item-card te-item-card--interactive"
                  style={{ cursor:'pointer' }}
                  onClick={() => openEditRepeat(r)}
                >
                  <span style={{ fontSize:22, flexShrink:0 }}>↻</span>

                  <div className="te-item-body">
                    <p className="te-item-name">{r.name}</p>

                    <p className="te-item-meta">
                      {on} · {formatTime(r.time)}
                    </p>
                  </div>

                  <button
                    className="te-item-delete"
                    onClick={e => {
                      e.stopPropagation()
                      deleteRepeat(r.id)
                    }}
                  >
                    ×
                  </button>
                </div>
              )
            })
          )
      )}

      {/* HISTORY TAB */}

      {tab === 'history' && (
        history.length === 0
          ? (
            <div className="te-empty">
              <div className="te-empty-icon" style={{ fontSize:28 }}>
                📜
              </div>

              <h3>No completed tasks yet</h3>
              <p>Tasks you mark as done will appear here.</p>
            </div>
          )
          : (
            <>
              <div style={{
                display:'flex',
                justifyContent:'flex-end',
                marginBottom:8
              }}>
                <button
                  className="te-text-btn"
                  onClick={clearHistory}
                >
                  🗑 Clear all
                </button>
              </div>

              {Object.entries(histGrps)
                .sort(([a],[b]) => b.localeCompare(a))
                .map(([date, dateItems]) => (
                  <div key={date}>
                    <p className="te-history-date">
                      {formatDate(date)}
                    </p>

                    {dateItems.map(item => (
                      <div key={item.id} className="te-history-card">
                        <div className="te-history-check">✓</div>

                        <div className="te-history-body">
                          <p className="te-history-name">
                            {item.name}
                          </p>

                          <p className="te-history-meta">
                            Due: {formatDate(item.due)} · Done at{' '}
                            {item.completedAt
                              ? new Date(item.completedAt).toLocaleTimeString(
                                  'en-PH',
                                  {
                                    hour:'2-digit',
                                    minute:'2-digit'
                                  }
                                )
                              : 'Unknown'}
                          </p>
                        </div>

                        <button
                          className="te-restore-btn"
                          title="Restore to Pending"
                          onClick={() => restoreItem(item.id)}
                        >
                          ↩
                        </button>

                        <button
                          className="te-history-delete"
                          title="Delete"
                          onClick={() => deleteItem(item.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                </div>
              ))}
            </>
          )
      )}

      {/* CHECKLIST TAB */}

      {tab === 'checklist' && (
        clItems.length === 0
          ? (
            <div className="te-empty">
              <div
                className="te-empty-icon"
                style={{ fontSize:24, fontWeight:700 }}
              >
                ☰
              </div>

              <h3>Nothing on your checklist</h3>

              <p>
                A quick tick-off list for anything that doesn't need a due date.
                <br />
                Click + to add an item.
              </p>
            </div>
          )
          : (
            <>
              <div style={{
                display:'flex',
                gap:8,
                justifyContent:'flex-end',
                marginBottom:8
              }}>
                {clItems.some(i => i.done) && (
                  <button
                    className="te-text-btn"
                    onClick={clearDoneChecklist}
                  >
                    ✓ Clear done
                  </button>
                )}

                <button
                  className="te-text-btn te-text-btn-red"
                  onClick={clearChecklist}
                >
                  🗑 Clear all
                </button>
              </div>

              {clItems.map(item => (
                <div key={item.id} className="te-checklist-item">
                  <button
                    className={`te-checklist-cb${item.done ? ' done' : ''}`}
                    onClick={() => toggleCl(item.id)}
                  >
                    {item.done && '✓'}
                  </button>

                  <span className={`te-checklist-name${item.done ? ' done' : ''}`}>
                    {item.name}
                  </span>

                  <button
                    className="te-item-delete"
                    onClick={() => deleteCl(item.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </>
          )
      )}

      {/* FAB */}

      <button
        className="te-fab"
        onClick={fabClick}
        title={tab === 'history' ? 'Clear history' : 'Add'}
        style={{
          background: tab === 'history' ? '#d9534f' : undefined
        }}
      >
        {tab === 'history' ? '🗑' : '+'}
      </button>

      {/* GOOGLE CLASSROOM CONNECTION MODAL */}

      {!isGuest && classroomConnectOpen && (
        <div
          className="te-classroom-overlay"
          onClick={event => {
            if (event.target === event.currentTarget) {
              setClassroomConnectOpen(false)
            }
          }}
        >
          <section
            className="te-classroom-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="te-classroom-title"
          >
            <div
              className="te-classroom-modal-icon"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24">
                <rect x="2" y="3" width="20" height="18" rx="3" fill="#0f9d58" />
                <rect x="5" y="6" width="14" height="12" rx="1.5" fill="#fff" />
                <circle cx="9" cy="10" r="1.7" fill="#fbbc04" />
                <circle cx="15" cy="10" r="1.7" fill="#4285f4" />
                <path
                  d="M6.7 15c.2-1.6 1-2.4 2.3-2.4s2.1.8 2.3 2.4M12.7 15c.2-1.6 1-2.4 2.3-2.4s2.1.8 2.3 2.4"
                  fill="none"
                  stroke="#0f9d58"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <h2 id="te-classroom-title">
              Connect Google Classroom
            </h2>

            <p className="te-classroom-description">
              You'll sign in with the Google account you use for Classroom.
              Eskwela Ta can read your class list and coursework details to
              help organize your tasks. We don't add or change anything in
              your classes.
            </p>

            <div className="te-classroom-warning" role="note">
              <span aria-hidden="true">⚠</span>

              <p>
                Make sure you pick the same Gmail account you actually use
                in Google Classroom. Signing in with a different account
                won't find your classes.
              </p>
            </div>

            <a
              className="te-classroom-privacy"
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noreferrer"
            >
              Learn more about our Privacy Policy
              <span aria-hidden="true">→</span>
            </a>

            <label className="te-classroom-skip">
              <input
                type="checkbox"
                checked={skipClassroomWarning}
                onChange={event => {
                  saveClassroomWarningPreference(event.target.checked)
                }}
              />

              <span>Don't show this again</span>
            </label>

            <footer className="te-classroom-actions">
              <button
                type="button"
                onClick={() => setClassroomConnectOpen(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={classroomLoading}
                onClick={() => {
                  setClassroomConnectOpen(false)
                  startGoogleClassroomConnection()
                }}
              >
                {classroomLoading ? 'Connecting...' : 'Continue'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* OTHER MODALS */}

      {modal === 'choose' && (
        <ChooseTypeSheet
          onClose={() => setModal(null)}
          onChoose={t => setModal(t)}
        />
      )}

      {modal === 'task' && (
        <TaskFormModal
          onClose={() => {
            setModal(null)
            setEdit(null)
          }}
          onAdd={addItem}
          editItem={editTarget}
        />
      )}

      {modal === 'event' && (
        <EventFormModal
          onClose={() => {
            setModal(null)
            setEdit(null)
          }}
          onAdd={addItem}
          editItem={editTarget}
        />
      )}

      {modal === 'repeat' && (
        <RepeatFormModal
          onClose={() => {
            setModal(null)
            setEdit(null)
          }}
          onAdd={addRepeat}
          editItem={editTarget}
        />
      )}

      {modal === 'checklist' && (
        <ChecklistModal
          onClose={() => setModal(null)}
          onAdd={addClItem}
        />
      )}

      {modal?.type === 'detail' && (
        <ItemDetailModal
          item={modal.item}
          onClose={() => setModal(null)}
          onEdit={item => openEdit(item)}
          onDelete={id => {
            deleteItem(id)
          }}
          onToggle={id => {
            toggleItem(id)
            showToast('Status updated!')
          }}
        />
      )}

    </div>
  )
}
