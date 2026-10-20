import { createRouter, createWebHistory } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', redirect: '/signature' },
        { path: 'signature', name: 'signature', component: () => import('@/views/web/SignatureView.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/signature' },
  ],
})

export default router
