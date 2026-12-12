import { describe, expect, it } from 'vitest'
import { currentBillingMonthStartUtc, estimateServiceCost } from './usage-cost'

describe('estimateServiceCost', () => {
  it('is free inside the 1,000 monthly tier', () => {
    const c = estimateServiceCost(250)
    expect(c.freeRemaining).toBe(750)
    expect(c.billableService).toBe(0)
    expect(c.costUsd).toBe(0)
    expect(c.costEgp).toBe(0)
  })

  it('charges from the 1,001st delivered message, with VAT, in USD and EGP', () => {
    const c = estimateServiceCost(2000)
    expect(c.freeRemaining).toBe(0)
    expect(c.billableService).toBe(1000)
    expect(c.costUsd).toBeCloseTo(1000 * 0.0036 * 1.14, 6)
    expect(c.costEgp).toBeCloseTo(1000 * 0.0036 * 1.14 * 56, 6)
  })

  it('never goes negative', () => {
    expect(estimateServiceCost(-5).serviceDelivered).toBe(0)
  })
})

describe('currentBillingMonthStartUtc', () => {
  it('returns the first instant of the UTC month', () => {
    expect(currentBillingMonthStartUtc(new Date('2026-12-12T23:30:00Z')).toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    )
  })
})
