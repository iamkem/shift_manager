import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatShiftTimeRange,
  formatShiftTimeRangeWithDayContext,
} from '../src/domain/presentation.ts'

test('shift time range keeps same-day shifts concise', () => {
  const shift = {
    startsAt: '2026-09-13T18:00:00',
    endsAt: '2026-09-13T22:00:00',
  }

  assert.equal(formatShiftTimeRangeWithDayContext(shift), formatShiftTimeRange(shift))
})

test('shift time range tells the worker when the shift ends the next day', () => {
  const shift = {
    startsAt: '2026-09-13T21:59:00',
    endsAt: '2026-09-14T01:59:00',
  }

  assert.match(formatShiftTimeRangeWithDayContext(shift), /21:59–01:59 hôm sau/)
})
