import axios from 'axios'
import { useSettingsStore } from '@/stores/settings'
import { useNetworkStore } from '@/stores/network'
import { useAuthStore } from '@/stores/auth'
import { trError } from '@/i18n'

export const http = axios.create({
  timeout: 20000,
})

http.interceptors.request.use((config) => {
  const settings = useSettingsStore()
  const network = useNetworkStore()
  const auth = useAuthStore()
  config.baseURL = settings.current.apiUrl
  if (!network.online) {
    return Promise.reject(new Error(trError('offlineHttp')))
  }
  const token = auth.session?.accessToken
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})
