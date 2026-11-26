<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { validateAdminToken } from '@/api/auth'
import { useI18n } from '@/i18n'
import LanguageToggle from '@/components/LanguageToggle.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const token = ref('')
const router = useRouter()
const route = useRoute()
const error = ref('')
const loading = ref(false)
const { t } = useI18n()

const handleLogin = async () => {
  if (loading.value) return
  const adminToken = token.value.trim()
  if (!adminToken) {
    error.value = t('login.emptyToken')
    return
  }
  
  loading.value = true
  error.value = ''
  
  try {
    await validateAdminToken(adminToken)
    // Persist admin token for subsequent API calls and route guard checks.
    localStorage.setItem('admin_token', adminToken)
    const redirect = route.query.redirect
    router.push(typeof redirect === 'string' ? redirect : '/')
  } catch (err) {
    const axiosError = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string }
    error.value =
      axiosError.response?.data?.error?.message ||
      t('login.errorFallback')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="grid min-h-dvh place-items-center bg-muted p-4 sm:p-8">
    <div class="grid w-full max-w-sm gap-4">
      <div class="flex justify-end"><LanguageToggle /></div>
      <Card>
        <CardHeader>
          <CardTitle><h1>{{ t('login.title') }}</h1></CardTitle>
        </CardHeader>
        <CardContent>
          <form class="grid gap-4" @submit.prevent="handleLogin">
            <div class="grid gap-2">
              <Label for="admin-token">{{ t('login.tokenPlaceholder') }}</Label>
              <Input
                id="admin-token"
                v-model="token"
                type="password"
                :aria-invalid="!!error"
                :aria-describedby="error ? 'login-error' : undefined"
                :disabled="loading"
              />
              <p v-if="error" id="login-error" role="alert" class="text-sm text-destructive">{{ error }}</p>
            </div>
            <Button type="submit" :disabled="loading">
              {{ loading ? t('login.loggingIn') : t('login.login') }}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  </main>
</template>
