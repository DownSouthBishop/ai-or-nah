import { describe, expect, it } from 'vitest'
import { band, freezeReset, nextStreak, rankFor } from './rules'

const answers = (right: number, wrong: number) => [...Array(wrong).fill(false), ...Array(right).fill(true)]

describe('confidence bands', () => {
  it('splits at 35 and 75; a tap (60) is Pretty sure', () => {
    expect([band(0), band(34), band(35), band(60), band(74), band(75), band(100)]).toEqual([
      'Guessing', 'Guessing', 'Pretty sure', 'Pretty sure', 'Pretty sure', 'Certain', 'Certain',
    ])
  })
})

describe('rank', () => {
  it('stays Easy Mark under 20 answers, even at 100%', () => {
    expect(rankFor(answers(19, 0)).name).toBe('Easy Mark')
  })
  it('applies thresholds on the last 40', () => {
    expect(rankFor(answers(19, 21)).name).toBe('Easy Mark') // 47.5%
    expect(rankFor(answers(20, 20)).name).toBe('Skeptic') // 50%
    expect(rankFor(answers(24, 16)).name).toBe('Spotter') // 60%
    expect(rankFor(answers(28, 12)).name).toBe('Sharp Eye') // 70%
    expect(rankFor(answers(34, 6)).name).toBe('Human Lie Detector') // 85%
  })
  it('ignores answers older than the last 40', () => {
    expect(rankFor([...answers(0, 100), ...answers(34, 6)]).name).toBe('Human Lie Detector')
  })
  it('answers_needed simulates appending right answers', () => {
    // 33/40 = 82.5%. One right answer drops the oldest (a wrong) -> 34/40 = 85%.
    const r = rankFor(answers(33, 7))
    expect(r.name).toBe('Sharp Eye')
    expect(r.answers_needed).toBe(1)
  })
  it('top rank has no next', () => {
    expect(rankFor(answers(40, 0))).toMatchObject({ next_name: null, answers_needed: null })
  })
})

describe('streak', () => {
  const base = { streak: 5, best_streak: 5, freezes_left: 1, last_daily_on: '2026-12-10' }
  it('consecutive day adds one', () => {
    expect(nextStreak(base, '2026-12-11')).toMatchObject({ streak: 6, best_streak: 6, used_freeze: false })
  })
  it('same day changes nothing', () => {
    expect(nextStreak(base, '2026-12-10')).toMatchObject({ streak: 5, freezes_left: 1 })
  })
  it('one missed day with a freeze uses it and keeps the streak', () => {
    expect(nextStreak(base, '2026-12-12')).toMatchObject({ streak: 6, freezes_left: 0, used_freeze: true })
  })
  it('one missed day without a freeze resets', () => {
    expect(nextStreak({ ...base, freezes_left: 0 }, '2026-12-12')).toMatchObject({ streak: 1, best_streak: 5 })
  })
  it('a longer gap resets even with a freeze', () => {
    expect(nextStreak(base, '2026-12-14')).toMatchObject({ streak: 1, freezes_left: 1 })
  })
  it('first daily ever starts at 1', () => {
    expect(nextStreak({ ...base, streak: 0, last_daily_on: null }, '2026-12-14').streak).toBe(1)
  })
})

describe('freeze reset', () => {
  it('free players reset to 1 and next reset is the coming Monday', () => {
    expect(freezeReset(null, '2026-12-13', false)).toEqual({ freezes_left: 1, freeze_reset_on: '2026-12-14' }) // Sunday
    expect(freezeReset(null, '2026-12-14', false)).toEqual({ freezes_left: 1, freeze_reset_on: '2026-12-21' }) // Monday
  })
  it('plus players reset to 3 on the 1st', () => {
    expect(freezeReset(null, '2026-12-13', true)).toEqual({ freezes_left: 3, freeze_reset_on: '2027-01-01' })
  })
  it('no reset before the date', () => {
    expect(freezeReset('2026-12-14', '2026-12-13', false)).toBeNull()
  })
})
