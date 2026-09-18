import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Session } from '@/types'
import {
  clearSession,
  credentialsMatch,
  loadSession,
  saveSession,
} from '@/services/repositories/session'

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(null)
  const loaded = ref(false)
  const isLoggedIn = computed(() => Boolean(session.value?.username))

  async function load() {
    session.value = await loadSession()
    loaded.value = true
  }

  async function login(username: string, password: string) {
    if (!credentialsMatch(username, password)) return false
    const next: Session = { username: username.trim(), loggedInAt: Date.now() }
    await saveSession(next)
    session.value = next
    return true
  }

  async function logout() {
    await clearSession()
    session.value = null
  }

  return { session, loaded, isLoggedIn, load, login, logout }
})
