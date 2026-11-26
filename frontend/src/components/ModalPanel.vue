<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { XIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'

const open = defineModel<boolean>('open', { required: true })
const props = withDefaults(defineProps<{
  title: string
  placement?: 'center' | 'side'
  maxWidth?: string
  dismissOutside?: boolean
}>(), { placement: 'center', maxWidth: '38rem', dismissOutside: true })

const content = ref<HTMLElement>()
const { t } = useI18n()
let previousFocus: HTMLElement | null = null
function focusPanel(event: Event) {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  event.preventDefault()
  void nextTick(() => content.value?.focus())
}
function restoreFocus(event: Event) {
  if (!previousFocus?.isConnected) return
  event.preventDefault()
  previousFocus.focus()
  previousFocus = null
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      :show-close-button="false"
      :aria-describedby="undefined"
      :style="{ '--modal-width': props.maxWidth }"
      :class="props.placement === 'side'
        ? 'top-0 right-0 left-auto h-dvh max-h-dvh w-full max-w-[min(var(--modal-width),100vw)] translate-x-0 translate-y-0 rounded-none p-0 sm:max-w-[min(var(--modal-width),100vw)]'
        : 'max-h-[calc(100dvh-2rem)] max-w-[min(var(--modal-width),calc(100%-2rem))] overflow-hidden p-0 sm:max-w-[min(var(--modal-width),calc(100%-2rem))]'"
      @pointer-down-outside="event => !props.dismissOutside && event.preventDefault()"
      @open-auto-focus="focusPanel"
      @close-auto-focus="restoreFocus"
    >
      <div ref="content" tabindex="-1" class="flex min-h-0 flex-col outline-none">
        <DialogHeader class="relative border-b px-5 py-4 pr-12">
          <DialogTitle :class="{ 'sr-only': !!$slots.header }">{{ props.title }}</DialogTitle>
          <slot name="header" />
          <DialogClose as-child>
            <Button type="button" variant="ghost" size="icon-sm" class="absolute top-3 right-3" :aria-label="t('buttons.close')">
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>
        <div class="min-h-0 overflow-auto p-5"><slot /></div>
        <div v-if="$slots.footer" class="flex flex-wrap justify-end gap-2 border-t px-5 py-4"><slot name="footer" /></div>
      </div>
    </DialogContent>
  </Dialog>
</template>
