import { createRouter, createWebHistory } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
        { path: 'products', name: 'products', component: () => import('@/views/ProductsView.vue') },
        { path: 'products/new', name: 'product-new', component: () => import('@/views/ProductFormView.vue') },
        { path: 'products/:id', name: 'product-edit', component: () => import('@/views/ProductFormView.vue') },
        { path: 'scan', name: 'scan', component: () => import('@/views/ScanView.vue') },
        { path: 'scale', name: 'scale', component: () => import('@/views/ScaleView.vue') },
        { path: 'hardware', name: 'hardware', component: () => import('@/views/HardwareView.vue') },
        { path: 'media', name: 'media', component: () => import('@/views/MediaView.vue') },
        { path: 'sync', name: 'sync', component: () => import('@/views/SyncView.vue') },
        { path: 'settings', name: 'settings', component: () => import('@/views/SettingsView.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
