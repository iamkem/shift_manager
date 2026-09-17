import { DayPicker } from '@daypicker/react'
import { vi } from '@daypicker/react/locale'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  composeBusinessShiftSchedule,
  formatBusinessShiftDuration,
  normalizeBusinessShiftTimeToHalfHour,
  splitBusinessShiftSchedule,
} from '../domain/businessShiftForm.ts'

interface BusinessShiftSchedulePickerProps {
  startsAtLocal: string
  endsAtLocal: string
  disabled: boolean
  onChange: (startsAtLocal: string, endsAtLocal: string) => void
}

const dateTriggerFormatter = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const standardTimeOptions = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2)
  const minutes = index % 2 === 0 ? '00' : '30'
  return `${String(hours).padStart(2, '0')}:${minutes}`
})

function formatDateValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function parseDateValue(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  next.setDate(next.getDate() + days)
  return next
}

function timeOptionsWithCurrent(current: string) {
  if (!current || standardTimeOptions.includes(current)) return standardTimeOptions
  return [...standardTimeOptions, current].sort()
}

function formatTimeOption(time: string, current: string) {
  if (time === current && !standardTimeOptions.includes(time)) return `${time} · giờ cũ`
  return time
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path d="M7 3v3M17 3v3M4.5 9h15M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  )
}

function DownIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16">
      <path d="m6 8 4 4 4-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  )
}

export function BusinessShiftSchedulePicker({
  startsAtLocal,
  endsAtLocal,
  disabled,
  onChange,
}: BusinessShiftSchedulePickerProps) {
  const schedule = splitBusinessShiftSchedule(startsAtLocal, endsAtLocal)
  const today = new Date()
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const todayValue = formatDateValue(todayStart)
  const tomorrow = addDays(todayStart, 1)
  const tomorrowValue = formatDateValue(tomorrow)
  const selectedDate = schedule.date
  const selectedDateObject = parseDateValue(selectedDate)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const selected = parseDateValue(schedule.date)
    return selected
      ? new Date(selected.getFullYear(), selected.getMonth(), 1)
      : new Date(todayStart.getFullYear(), todayStart.getMonth(), 1)
  })
  const calendarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!calendarOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (calendarRef.current && !calendarRef.current.contains(event.target as Node)) {
        setCalendarOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setCalendarOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [calendarOpen])

  const startTimeOptions = useMemo(() => timeOptionsWithCurrent(schedule.startTime), [schedule.startTime])
  const endTimeOptions = useMemo(() => timeOptionsWithCurrent(schedule.endTime), [schedule.endTime])
  const composed = composeBusinessShiftSchedule(selectedDate, schedule.startTime, schedule.endTime)
  const duration = formatBusinessShiftDuration(composed.startsAtLocal, composed.endsAtLocal)
  const composedParts = splitBusinessShiftSchedule(composed.startsAtLocal, composed.endsAtLocal)
  const startsInPast = Boolean(
    composed.startsAtLocal
    && new Date(composed.startsAtLocal).getTime() <= Date.now(),
  )
  const selectedIsToday = selectedDate === todayValue

  function isPastStartTime(time: string) {
    if (!selectedIsToday || !time) return false
    return new Date(`${selectedDate}T${time}`).getTime() <= Date.now()
  }

  function updateSchedule(date: string, startTime: string, endTime: string) {
    const next = composeBusinessShiftSchedule(date, startTime, endTime)
    onChange(next.startsAtLocal, next.endsAtLocal)
  }

  function chooseDate(date: Date) {
    const dateValue = formatDateValue(date)
    const startTime = dateValue === selectedDate
      ? schedule.startTime
      : normalizeBusinessShiftTimeToHalfHour(schedule.startTime)
    const endTime = dateValue === selectedDate
      ? schedule.endTime
      : normalizeBusinessShiftTimeToHalfHour(schedule.endTime)

    setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    updateSchedule(dateValue, startTime, endTime)
    setCalendarOpen(false)
  }

  function openCalendar() {
    if (disabled) return
    const parsed = parseDateValue(selectedDate) ?? todayStart
    setCalendarMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1))
    setCalendarOpen((current) => !current)
  }

  return (
    <div className="business-schedule-picker">
      <div className="business-schedule-date">
        <span className="business-schedule-label">Ngày làm</span>
        <div className="business-calendar" ref={calendarRef}>
          <button
            className="business-calendar-trigger"
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={calendarOpen}
            aria-controls="business-shift-calendar"
            onClick={openCalendar}
          >
            <CalendarIcon />
            <span>
              {selectedDateObject
                ? dateTriggerFormatter.format(selectedDateObject)
                : 'Chọn ngày làm'}
            </span>
            <DownIcon />
          </button>

          {calendarOpen ? (
            <div
              className="business-calendar-popover"
              id="business-shift-calendar"
              role="dialog"
              aria-label="Chọn ngày làm"
            >
              <DayPicker
                mode="single"
                locale={vi}
                weekStartsOn={1}
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                selected={selectedDateObject ?? undefined}
                onSelect={(date) => {
                  if (date) chooseDate(date)
                }}
                disabled={{ before: todayStart }}
                startMonth={new Date(todayStart.getFullYear(), todayStart.getMonth(), 1)}
                showOutsideDays={false}
                fixedWeeks
                classNames={{
                  root: 'business-daypicker',
                  months: 'business-daypicker-months',
                  month: 'business-daypicker-month',
                  month_caption: 'business-daypicker-caption',
                  caption_label: 'business-daypicker-caption-label',
                  nav: 'business-daypicker-nav',
                  button_previous: 'business-daypicker-nav-button',
                  button_next: 'business-daypicker-nav-button',
                  chevron: 'business-daypicker-chevron',
                  month_grid: 'business-daypicker-grid',
                  weekdays: 'business-daypicker-weekdays',
                  weekday: 'business-daypicker-weekday',
                  weeks: 'business-daypicker-weeks',
                  week: 'business-daypicker-week',
                  day: 'business-daypicker-day',
                  day_button: 'business-daypicker-day-button',
                  selected: 'business-daypicker-day--selected',
                  today: 'business-daypicker-day--today',
                  outside: 'business-daypicker-day--outside',
                  disabled: 'business-daypicker-day--disabled',
                }}
              />

              <div className="business-daypicker-shortcuts" aria-label="Chọn nhanh ngày làm">
                <button
                  className={selectedDate === todayValue ? 'business-daypicker-shortcut business-daypicker-shortcut--active' : 'business-daypicker-shortcut'}
                  type="button"
                  onClick={() => chooseDate(todayStart)}
                >
                  Hôm nay
                </button>
                <button
                  className={selectedDate === tomorrowValue ? 'business-daypicker-shortcut business-daypicker-shortcut--active' : 'business-daypicker-shortcut'}
                  type="button"
                  onClick={() => chooseDate(tomorrow)}
                >
                  Ngày mai
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="business-schedule-time-row">
        <label>
          <span>Bắt đầu</span>
          <select
            name="shift-start-time"
            value={schedule.startTime}
            disabled={disabled || !selectedDate}
            onChange={(event) => updateSchedule(selectedDate, event.target.value, schedule.endTime)}
          >
            <option value="">Chọn giờ</option>
            {startTimeOptions.map((time) => (
              <option
                key={time}
                value={time}
                disabled={time !== schedule.startTime && isPastStartTime(time)}
              >
                {formatTimeOption(time, schedule.startTime)}
              </option>
            ))}
          </select>
        </label>

        <span className="business-schedule-arrow" aria-hidden="true">→</span>

        <label>
          <span>Kết thúc</span>
          <select
            name="shift-end-time"
            value={schedule.endTime}
            disabled={disabled || !selectedDate}
            onChange={(event) => updateSchedule(selectedDate, schedule.startTime, event.target.value)}
          >
            <option value="">Chọn giờ</option>
            {endTimeOptions.map((time) => (
              <option key={time} value={time}>{formatTimeOption(time, schedule.endTime)}</option>
            ))}
          </select>
        </label>

        {duration ? (
          <div className="business-schedule-summary" aria-live="polite">
            <span className="business-schedule-summary__label">Thời lượng</span>
            <strong>{duration}</strong>
            {composedParts.endsNextDay ? <span>Kết thúc ngày hôm sau</span> : null}
          </div>
        ) : null}
      </div>

      {startsInPast ? (
        <p className="business-schedule-warning" role="status">
          Thời gian này đã qua. Chọn thời gian mới để đăng ca.
        </p>
      ) : null}
    </div>
  )
}
