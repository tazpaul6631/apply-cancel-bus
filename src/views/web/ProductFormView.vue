<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { createProductSchema } from '@/schemas/product'
import { createProduct, getProduct, updateProduct } from '@/services/repositories/products'
import { useScan } from '@/composables/useScan'
import { useHardwareStore } from '@/stores/hardware'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { last, error, nativeScan } = useScan()
const hardware = useHardwareStore()
const id = String(route.params.id || '')
const editing = Boolean(id)
const saving = ref(false)

const { defineField, handleSubmit, errors, setValues, setFieldValue } = useForm({
  validationSchema: computed(() => {
    void locale.value
    return toTypedSchema(createProductSchema())
  }),
  initialValues: {
    sku: '',
    name: '',
    barcode: '',
    price: 0,
    stock: 0,
    weight: undefined,
    unit: 'pcs',
    note: '',
  },
})

const [sku, skuAttrs] = defineField('sku')
const [name, nameAttrs] = defineField('name')
const [barcode, barcodeAttrs] = defineField('barcode')
const [price, priceAttrs] = defineField('price')
const [stock, stockAttrs] = defineField('stock')
const [weight, weightAttrs] = defineField('weight')
const [unit, unitAttrs] = defineField('unit')
const [note, noteAttrs] = defineField('note')

onMounted(async () => {
  if (!editing) return
  const product = await getProduct(id)
  if (!product) {
    toast.add({ severity: 'error', summary: t('product.notFound'), life: 2500 })
    router.push('/products')
    return
  }
  setValues({
    sku: product.sku,
    name: product.name,
    barcode: product.barcode || '',
    price: product.price,
    stock: product.stock,
    weight: product.weight ?? undefined,
    unit: product.unit,
    note: product.note || '',
  })
})

const submit = handleSubmit(async (values) => {
  saving.value = true
  try {
    if (editing) await updateProduct(id, values)
    else await createProduct(values)
    toast.add({ severity: 'success', summary: t('product.saved'), life: 2000 })
    router.push('/products')
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('product.saveError'),
      detail: err instanceof Error ? err.message : String(err),
      life: 3500,
    })
  } finally {
    saving.value = false
  }
})

async function fillBarcode() {
  await nativeScan()
  if (last.value) setFieldValue('barcode', last.value.value)
}

function fillWeight() {
  if (hardware.liveWeight) setFieldValue('weight', hardware.liveWeight.weight)
}
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ editing ? t('product.editTitle') : t('product.addTitle') }}</h2>
      <p>{{ t('product.validateHint') }}</p>
    </div>
    <Button :label="t('common.back')" text @click="router.push('/products')" />
  </div>

  <form class="panel" style="max-width:720px;display:grid;gap:12px" @submit.prevent="submit">
    <div>
      <label>{{ t('product.sku') }}</label>
      <InputText id="sku" name="sku" v-model="sku" v-bind="skuAttrs" class="w-full" style="width:100%" />
      <small class="p-error">{{ errors.sku }}</small>
    </div>
    <div>
      <label>{{ t('product.name') }}</label>
      <InputText id="name" name="name" v-model="name" v-bind="nameAttrs" style="width:100%" />
      <small class="p-error">{{ errors.name }}</small>
    </div>
    <div>
      <label>{{ t('product.barcode') }}</label>
      <div style="display:flex;gap:8px">
        <InputText id="barcode" name="barcode" v-model="barcode" v-bind="barcodeAttrs" style="flex:1" />
        <Button type="button" icon="pi pi-qrcode" :label="t('product.scan')" @click="fillBarcode" />
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div>
        <label>{{ t('product.price') }}</label>
        <InputNumber id="price" name="price" v-model="price" v-bind="priceAttrs" :min="0" style="width:100%" />
        <small class="p-error">{{ errors.price }}</small>
      </div>
      <div>
        <label>{{ t('product.stock') }}</label>
        <InputNumber id="stock" name="stock" v-model="stock" v-bind="stockAttrs" :min="0" style="width:100%" />
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div>
        <label>{{ t('product.weight') }}</label>
        <div style="display:flex;gap:8px">
          <InputNumber id="weight" name="weight" v-model="weight" v-bind="weightAttrs" :min="0" :max-fraction-digits="3"
            style="flex:1" />
          <Button type="button" :label="t('product.fromScale')" @click="fillWeight" />
        </div>
      </div>
      <div>
        <label>{{ t('product.unit') }}</label>
        <InputText id="unit" name="unit" v-model="unit" v-bind="unitAttrs" />
      </div>
    </div>
    <div>
      <label>{{ t('product.note') }}</label>
      <Textarea id="note" name="note" v-model="note" v-bind="noteAttrs" rows="3" style="width:100%" />
    </div>
    <Message v-if="error" severity="warn">{{ error }}</Message>
    <Button type="submit" :loading="saving" :label="t('product.saveSqlite')" icon="pi pi-save" />
  </form>
</template>
