<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { activeDecision, settleDecision } from './decision'

const code = ref('')
const error = ref(false)
const otpInputId = useId()
const otpErrorId = useId()
function focusOtp(event?: Event) {
  if (activeDecision.value?.kind !== 'otp') return
  event?.preventDefault()
  void nextTick(() => requestAnimationFrame(() => {
    if (activeDecision.value?.kind === 'otp') document.getElementById(otpInputId)?.focus()
  }))
}
watch(activeDecision, () => { code.value = ''; error.value = false; focusOtp() })
function submit() {
  const decision = activeDecision.value
  if (!decision) return
  if (decision.kind === 'otp' && !/^\d{6}$/.test(code.value)) {
    error.value = true
    return
  }
  settleDecision(code.value)
}
</script>

<template>
  <AlertDialog :open="!!activeDecision" @update:open="value => !value && settleDecision()">
    <AlertDialogContent
      v-if="activeDecision"
      @escape-key-down="event => activeDecision?.kind === 'otp' && event.preventDefault()"
      @open-auto-focus="focusOtp"
    >
      <form class="grid gap-4" @submit.prevent="submit">
        <AlertDialogHeader>
          <AlertDialogTitle>{{ activeDecision.title }}</AlertDialogTitle>
          <AlertDialogDescription>{{ activeDecision.message }}</AlertDialogDescription>
        </AlertDialogHeader>
        <div v-if="activeDecision.kind === 'otp'" class="grid gap-2">
          <Input
            :id="otpInputId" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
            :aria-label="activeDecision.placeholder" :placeholder="activeDecision.placeholder"
            :aria-invalid="error" :aria-describedby="error ? otpErrorId : undefined"
          />
          <p v-if="error" :id="otpErrorId" role="alert" class="text-sm text-destructive">{{ activeDecision.invalidCode }}</p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel as-child>
            <Button type="button" variant="outline">{{ activeDecision.cancelLabel }}</Button>
          </AlertDialogCancel>
          <Button type="submit">{{ activeDecision.actionLabel }}</Button>
        </AlertDialogFooter>
      </form>
    </AlertDialogContent>
  </AlertDialog>
</template>
