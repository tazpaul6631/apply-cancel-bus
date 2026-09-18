<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { deleteProduct, listProducts } from '@/services/repositories/products'
import { formatDateTime, formatMoney } from '@/utils/format'
import type { Product } from '@/types'

const { t } = useI18n()
const router = useRouter()
const confirm = useConfirm()
const toast = useToast()
const products = ref<Product[]>([])
const q = ref('')

async function load() {
  products.value = await listProducts()
}

function filtered() {
  const term = q.value.trim().toLowerCase()
  if (!term) return products.value
  return products.value.filter((p) =>
    [p.sku, p.name, p.barcode].some((v) => (v || '').toLowerCase().includes(term)),
  )
}

function remove(product: Product) {
  confirm.require({
    header: t('product.deleteTitle'),
    message: t('product.deleteMessage', { name: product.name }),
    acceptLabel: t('common.delete'),
    rejectLabel: t('common.cancel'),
    accept: async () => {
      await deleteProduct(product.id)
      toast.add({ severity: 'success', summary: t('product.deleted'), life: 2000 })
      await load()
    },
  })
}

onMounted(load)
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ t('product.title') }}</h2>
      <p>{{ t('product.subtitle') }}</p>
    </div>
    <Button :label="t('product.add')" icon="pi pi-plus" @click="router.push('/products/new')" />
  </div>

  <div class="panel">
    <InputText id="product-search" name="product-search" v-model="q" :placeholder="t('product.searchPlaceholder')"
      style="width:min(360px,100%);margin-bottom:12px" />
    <div class="table-wrap">
      <DataTable :value="filtered()" paginator :rows="10" striped-rows row-hover scrollable>
        <Column field="sku" :header="t('product.sku')" sortable />
        <Column field="name" :header="t('product.name')" sortable />
        <Column field="barcode" :header="t('product.barcode')" />
        <Column :header="t('product.price')">
          <template #body="{ data }">{{ formatMoney(data.price) }}</template>
        </Column>
        <Column field="stock" :header="t('product.stock')" />
        <Column :header="t('product.sync')">
          <template #body="{ data }">
            <Tag :value="data.syncStatus" :severity="data.syncStatus === 'synced' ? 'success' : 'warning'" />
          </template>
        </Column>
        <Column :header="t('product.updated')">
          <template #body="{ data }">{{ formatDateTime(data.updatedAt) }}</template>
        </Column>
        <Column header="">
          <template #body="{ data }">
            <Button icon="pi pi-pencil" text rounded @click="router.push(`/products/${data.id}`)" />
            <Button icon="pi pi-trash" text rounded severity="danger" @click="remove(data)" />
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>
