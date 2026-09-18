import axios from 'axios'
import { useSettingsStore } from '@/stores/settings'
import { useNetworkStore } from '@/stores/network'
import { trError } from '@/i18n'

export const http = axios.create({
  timeout: 20000,
})

http.interceptors.request.use((config) => {
  const settings = useSettingsStore()
  const network = useNetworkStore()
  config.baseURL = settings.current.apiUrl
  if (!network.online) {
    return Promise.reject(new Error(trError('offlineHttp')))
  }
  return config
})
