<script setup lang="ts">
import { computed } from 'vue'
import { LanguagesIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'

const { locale, setLocale } = useI18n()
const currentLabel = computed(() => (locale.value === 'zh' ? '中文' : 'EN'))
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button type="button" variant="ghost" size="sm">
        <LanguagesIcon aria-hidden="true" />
        {{ currentLabel }}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem lang="en" @select="setLocale('en')">English</DropdownMenuItem>
      <DropdownMenuItem lang="zh" @select="setLocale('zh')">中文</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
