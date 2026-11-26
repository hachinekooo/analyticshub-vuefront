import { describe, expect, it } from 'vitest'
import { activeDecision, confirmAction, DecisionCancelled, requestOtp, settleDecision } from './decision'

describe('admin decisions', () => {
  const labels = { actionLabel: 'Continue', cancelLabel: 'Cancel' }

  it('does not treat a pending OTP challenge as a cancel during an open confirmation', async () => {
    const confirm = confirmAction('Review deletion', 'Delete project', labels)
    const otp = requestOtp('Authorization required', 'Verification', { ...labels, placeholder: 'Code', invalidCode: 'Invalid code' })
    const cancelled = expect(confirm).rejects.toBeInstanceOf(DecisionCancelled)
    expect(activeDecision.value?.kind).toBe('confirm')
    settleDecision()
    await cancelled
    expect(activeDecision.value?.kind).toBe('otp')
    settleDecision('000123')
    await expect(otp).resolves.toBe('000123')
    expect(activeDecision.value).toBeUndefined()
  })
})
