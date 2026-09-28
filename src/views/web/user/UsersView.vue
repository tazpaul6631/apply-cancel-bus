<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import Skeleton from 'primevue/skeleton'
import Dialog from 'primevue/dialog'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { deleteUser, queryUserResult } from '@/services/api/user'
import { readApiFailure } from '@/services/api/error'
import { useAuthStore } from '@/stores/auth'
import { formatDateTime } from '@/utils/format'
import type { ViewUser } from '@/types/api'
import UserFormView from '@/views/user/UserFormView.vue'

const { t } = useI18n()
const confirm = useConfirm()
const toast = useToast()
const auth = useAuthStore()
const users = ref<ViewUser[]>([])
const q = ref('')
const loading = ref(false)
const formOpen = ref(false)
const editingId = ref<string | null>(null)
const skeletonRows = Array.from({ length: 8 }, (_, index) => ({ id: `sk-${index}` }))
const tableRows = computed(() => (loading.value ? skeletonRows : users.value))

async function load() {
  loading.value = true
  try {
    const res = await queryUserResult({
      page: 1,
      pageSize: 100,
      keyword: q.value.trim() || undefined,
    })
    if (!res.success) {
      users.value = []
      toast.add({ severity: 'error', summary: res.message || t('user.loadError'), life: 3500 })
      return
    }
    users.value = res.data?.items ?? []
  } catch (err) {
    users.value = []
    toast.add({ severity: 'error', summary: readApiFailure(err) || t('user.loadError'), life: 3500 })
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  formOpen.value = true
}

function openEdit(id: string) {
  editingId.value = id
  formOpen.value = true
}

function closeForm() {
  formOpen.value = false
  editingId.value = null
}

async function onSaved() {
  closeForm()
  toast.add({ severity: 'success', summary: t('user.saved'), life: 2000 })
  await load()
}

function remove(user: ViewUser) {
  confirm.require({
    header: t('user.deleteTitle'),
    message: t('user.deleteMessage', { name: user.name || user.email || user.code }),
    acceptLabel: t('common.delete'),
    rejectLabel: t('common.cancel'),
    acceptIcon: 'pi pi-trash',
    acceptClass: 'p-button-danger',
    rejectClass: 'p-button-secondary',
    acceptProps: {
      raised: true,
      ripple: false,
      icon: 'pi pi-trash',
    },
    rejectProps: {
      text: true,
      raised: false,
      ripple: false,
    },
    accept: async () => {
      try {
        const updatedBy = auth.session?.userId
        const res = await deleteUser(user.id, updatedBy ? { updatedBy } : undefined)
        if (!res.success) {
          toast.add({ severity: 'error', summary: res.message || t('user.deleteError'), life: 3500 })
          return
        }
        toast.add({ severity: 'success', summary: res.message || t('user.deleted'), life: 2000 })
        await load()
      } catch (err) {
        toast.add({ severity: 'error', summary: readApiFailure(err) || t('user.deleteError'), life: 3500 })
      }
    },
  })
}

onMounted(load)
</script>

<template>
  <div class="page-fill">
    <div class="panel page-fill-panel">
      <div class="user-toolbar">
        <div class="user-search-toolbar">
          <InputText id="user-search" name="user-search" v-model="q" :placeholder="t('user.searchPlaceholder')"
            style="width:min(360px,100%)" @keydown.enter="load" />
          <Button :label="t('common.search')" raised :ripple="false" icon="pi pi-search" :loading="loading"
            @click="load" />
        </div>

        <div class="user-add-toolbar">
          <Button :label="t('user.add')" raised :ripple="false" icon="pi pi-plus" @click="openCreate" />
        </div>
      </div>
      <div class="table-wrap table-wrap-fill">
        <DataTable :value="tableRows" paginator :rows="10" :rows-per-page-options="[5, 10, 20]" striped-rows row-hover
          scrollable scroll-height="flex"
          paginator-template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
          current-page-report-template="Showing {first} to {last} of {totalRecords} entries">
          <Column field="code" :header="t('user.code')" :sortable="!loading">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="60%" height="1rem" />
              <span v-else>{{ data.code }}</span>
            </template>
          </Column>
          <Column field="email" :header="t('user.email')" :sortable="!loading">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <span v-else>{{ data.email }}</span>
            </template>
          </Column>
          <Column field="name" :header="t('user.name')" :sortable="!loading">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="65%" height="1rem" />
              <span v-else>{{ data.name }}</span>
            </template>
          </Column>
          <Column :header="t('user.active')">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="3rem" height="1.25rem" />
              <Tag v-else :value="data.isActive ? t('common.yes') : t('common.no')"
                :severity="data.isActive ? 'success' : 'secondary'" />
            </template>
          </Column>
          <Column :header="t('user.updated')">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="50%" height="1rem" />
              <span v-else>{{ formatDateTime(data.updatedAt) }}</span>
            </template>
          </Column>
          <Column :header="t('common.actions')" class="actions">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="4rem" height="2rem" />
              <template v-else>
                <Button icon="pi pi-pencil" raised :ripple="false" @click="openEdit(data.id)" />
                <Button icon="pi pi-trash" raised :ripple="false" severity="danger" @click="remove(data)" />
              </template>
            </template>
          </Column>
          <template #empty>
            <div class="table-empty">
              <i class="pi pi-inbox" />
              <p class="table-empty-title">{{ t('user.emptyTitle') }}</p>
              <p>{{ t('user.emptyHint') }}</p>
            </div>
          </template>
        </DataTable>
      </div>
    </div>

    <Dialog v-model:visible="formOpen" modal dismissable-mask :closable="false"
      :header="editingId ? t('user.editTitle') : t('user.addTitle')" :style="{ width: 'min(520px, 96vw)' }"
      @hide="closeForm">
      <UserFormView v-if="formOpen" :user-id="editingId" @saved="onSaved" @cancel="closeForm" />
    </Dialog>
  </div>
</template>
