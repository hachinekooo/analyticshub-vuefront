import { shallowRef } from 'vue'

export class DecisionCancelled extends Error {}

type Decision = {
  title: string
  message: string
  actionLabel: string
  cancelLabel: string
  kind: 'confirm' | 'otp'
  placeholder?: string
  invalidCode?: string
  resolve: (value: string) => void
  reject: (reason: DecisionCancelled) => void
}

export const activeDecision = shallowRef<Decision>()
const waiting: Decision[] = []

function present(request: Omit<Decision, 'resolve' | 'reject'>) {
  return new Promise<string>((resolve, reject) => {
    const decision = { ...request, resolve, reject }
    if (activeDecision.value) waiting.push(decision)
    else activeDecision.value = decision
  })
}

export async function confirmAction(message: string, title: string, labels: { actionLabel: string; cancelLabel: string }) {
  await present({ kind: 'confirm', title, message, ...labels })
}

export function requestOtp(message: string, title: string, labels: {
  actionLabel: string
  cancelLabel: string
  placeholder: string
  invalidCode: string
}) {
  return present({ kind: 'otp', title, message, ...labels })
}

export function settleDecision(value?: string) {
  const decision = activeDecision.value
  if (!decision) return
  activeDecision.value = waiting.shift()
  if (value === undefined) decision.reject(new DecisionCancelled())
  else decision.resolve(value)
}
