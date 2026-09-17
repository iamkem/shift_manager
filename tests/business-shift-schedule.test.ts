import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as shiftForm from '../src/domain/businessShiftForm.ts'

const editorSource = readFileSync(new URL('../src/components/BusinessShiftEditor.tsx', import.meta.url), 'utf8')
const schedulePickerSource = readFileSync(new URL('../src/components/BusinessShiftSchedulePicker.tsx', import.meta.url), 'utf8')
const stylesSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

interface ScheduleResult {
  startsAtLocal: string
  endsAtLocal: string
}

test('business shift schedule composes same-day and overnight local datetimes', () => {
  const compose = (shiftForm as unknown as {
    composeBusinessShiftSchedule?: (date: string, startTime: string, endTime: string) => ScheduleResult
  }).composeBusinessShiftSchedule

  assert.equal(typeof compose, 'function')
  if (!compose) return

  assert.deepEqual(compose('2026-09-15', '17:00', '22:00'), {
    startsAtLocal: '2026-09-15T17:00',
    endsAtLocal: '2026-09-15T22:00',
  })
  assert.deepEqual(compose('2026-09-15', '22:00', '02:00'), {
    startsAtLocal: '2026-09-15T22:00',
    endsAtLocal: '2026-09-16T02:00',
  })
})

test('choosing a work date before times preserves the selected date', () => {
  const compose = (shiftForm as unknown as {
    composeBusinessShiftSchedule?: (date: string, startTime: string, endTime: string) => ScheduleResult
  }).composeBusinessShiftSchedule
  const split = (shiftForm as unknown as {
    splitBusinessShiftSchedule?: (startsAtLocal: string, endsAtLocal: string) => {
      date: string
      startTime: string
      endTime: string
      endsNextDay: boolean
    }
  }).splitBusinessShiftSchedule

  assert.equal(typeof compose, 'function')
  assert.equal(typeof split, 'function')
  if (!compose || !split) return

  const partial = compose('2026-09-20', '', '')
  assert.deepEqual(partial, {
    startsAtLocal: '2026-09-20T',
    endsAtLocal: '',
  })
  assert.equal(split(partial.startsAtLocal, partial.endsAtLocal).date, '2026-09-20')
})

test('business shift schedule exposes date, time and duration for an existing overnight shift', () => {
  const split = (shiftForm as unknown as {
    splitBusinessShiftSchedule?: (startsAtLocal: string, endsAtLocal: string) => {
      date: string
      startTime: string
      endTime: string
      endsNextDay: boolean
    }
  }).splitBusinessShiftSchedule
  const formatDuration = (shiftForm as unknown as {
    formatBusinessShiftDuration?: (startsAtLocal: string, endsAtLocal: string) => string
  }).formatBusinessShiftDuration

  assert.equal(typeof split, 'function')
  assert.equal(typeof formatDuration, 'function')
  if (!split || !formatDuration) return

  assert.deepEqual(split('2026-09-15T22:00', '2026-09-16T02:30'), {
    date: '2026-09-15',
    startTime: '22:00',
    endTime: '02:30',
    endsNextDay: true,
  })
  assert.equal(formatDuration('2026-09-15T22:00', '2026-09-16T02:30'), '4 giờ 30 phút')
})

test('business shift editor replaces datetime-local fields with the visual schedule picker', () => {
  assert.doesNotMatch(editorSource, /type="datetime-local"/)
  assert.match(editorSource, /BusinessShiftSchedulePicker/)
  assert.match(schedulePickerSource, /from '@daypicker\/react'/)
  assert.match(schedulePickerSource, /from '@daypicker\/react\/locale'/)
  assert.match(schedulePickerSource, /<DayPicker/)
  assert.doesNotMatch(schedulePickerSource, /getCalendarDays|business-calendar-weekdays|business-calendar-days/)
  assert.match(schedulePickerSource, />\s*Hôm nay\s*</)
  assert.match(schedulePickerSource, />\s*Ngày mai\s*</)
  assert.match(schedulePickerSource, /Kết thúc ngày hôm sau/)
  assert.match(schedulePickerSource, /isPastStartTime/)
})

test('date picker keeps one visible trigger while shortcuts live inside the popover', () => {
  assert.match(schedulePickerSource, /aria-haspopup="dialog"/)
  assert.match(schedulePickerSource, /business-daypicker-shortcuts/)
  assert.doesNotMatch(schedulePickerSource, /business-schedule-shortcuts|business-schedule-selected-date|Chọn ngày khác/)
  assert.match(schedulePickerSource, /giờ cũ/)
  assert.match(schedulePickerSource, /standardTimeOptions\.includes\(time\)/)
})

test('changing the work date normalizes legacy minute values to the nearest half hour', () => {
  const normalizeTime = (shiftForm as unknown as {
    normalizeBusinessShiftTimeToHalfHour?: (value: string) => string
  }).normalizeBusinessShiftTimeToHalfHour

  assert.equal(typeof normalizeTime, 'function')
  if (!normalizeTime) return

  assert.equal(normalizeTime('12:28'), '12:30')
  assert.equal(normalizeTime('17:28'), '17:30')
  assert.equal(normalizeTime('08:00'), '08:00')
  assert.equal(normalizeTime('23:50'), '23:30')
  assert.match(schedulePickerSource, /normalizeBusinessShiftTimeToHalfHour\(schedule\.startTime\)/)
  assert.match(schedulePickerSource, /normalizeBusinessShiftTimeToHalfHour\(schedule\.endTime\)/)
})

test('business pay display formats Vietnamese thousands while form state remains numeric text', () => {
  const formatPay = (shiftForm as unknown as {
    formatBusinessPayInput?: (value: string) => string
  }).formatBusinessPayInput
  const normalizeInteger = (shiftForm as unknown as {
    normalizeBusinessIntegerInput?: (value: string) => string
  }).normalizeBusinessIntegerInput

  assert.equal(typeof formatPay, 'function')
  assert.equal(typeof normalizeInteger, 'function')
  if (!formatPay || !normalizeInteger) return

  assert.equal(formatPay('80000'), '80.000')
  assert.equal(formatPay('1500000'), '1.500.000')
  assert.equal(formatPay(''), '')
  assert.equal(normalizeInteger('1.500.000 đ'), '1500000')
})

test('schedule summary reads as lightweight information instead of another control', () => {
  assert.match(schedulePickerSource, /duration\s*\?\s*\(/)
  assert.doesNotMatch(schedulePickerSource, /duration \|\| 'Chưa chọn'/)
  assert.match(schedulePickerSource, /Thời lượng/)
  assert.match(stylesSource, /\.business-schedule-picker\s*\{[\s\S]*?padding:\s*0;[\s\S]*?border:\s*0;/)
  assert.match(stylesSource, /\.business-schedule-summary\s*\{[\s\S]*?background:\s*transparent/)
})

test('shift editor selects share one custom chevron while keeping native option menus', () => {
  assert.match(stylesSource, /\.business-editor-grid select\s*\{[\s\S]*?appearance:\s*none;[\s\S]*?background-image:\s*url\(/)
  assert.match(stylesSource, /\.business-schedule-time-row select\s*\{[\s\S]*?appearance:\s*none;[\s\S]*?background-image:\s*url\(/)
  assert.match(stylesSource, /background-position:\s*right 14px center/)
  assert.match(stylesSource, /background-size:\s*14px/)
})

test('editor number controls avoid browser spinners and desktop actions do not cover the form', () => {
  assert.match(editorSource, /name="shift-slots"[\s\S]*?type="text"/)
  assert.match(editorSource, /name="shift-pay"[\s\S]*?type="text"/)
  assert.match(stylesSource, /\.business-editor-actions\s*\{[\s\S]*?position:\s*static/)
  assert.match(stylesSource, /@media \(max-width: 760px\)[\s\S]*?\.business-editor-actions\s*\{[\s\S]*?position:\s*sticky/)
})
