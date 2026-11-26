<script setup lang="ts">
import { RouterView } from 'vue-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import DecisionHost from '@/components/DecisionHost.vue'
</script>

<template>
  <TooltipProvider :delay-duration="250">
    <RouterView />
    <DecisionHost />
  </TooltipProvider>
  <Toaster rich-colors position="top-right" />
</template>
