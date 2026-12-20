<script setup lang="ts">
import { Share2, X } from 'lucide-vue-next'
import type { CountdownEvent } from '~/types/event'
import { formatDate } from '~/types/event'
import type { EventCategory } from '~/types/category'
import {
  decodeSharedEvent,
  encodeSharedEvent,
  type SharedEvent,
} from '~/utils/sharedEvent'
import { createId } from '~/utils/createId'
const props = defineProps<{
  event?: CountdownEvent
  category?: EventCategory
  categories: EventCategory[]
  events: CountdownEvent[]
  initialLink?: string
  saveEvent: (event: CountdownEvent) => Promise<boolean>
}>()
const emit = defineEmits<{ close: []; imported: [] }>()
const dialog = ref<HTMLDialogElement>()
const busy = ref(false)
const close = () => {
  if (!busy.value) emit('close')
}
const { onBackdropPointerDown, onBackdropClick } = useModalDialog(dialog, close)
const includeNote = ref(false)
const link = ref(props.initialLink || '')
const received = ref<SharedEvent>()
const selectedCategory = ref('')
const error = ref('')
const status = ref('')
const output = ref('')
const linkField = ref<HTMLTextAreaElement>()
function resetPreview() {
  received.value = undefined
  error.value = ''
  status.value = ''
}
function preview() {
  error.value = ''
  status.value = ''
  received.value = undefined
  try {
    received.value = decodeSharedEvent(
      link.value.trim(),
      window.location.origin,
    )
    selectedCategory.value =
      props.categories.find(
        (c) =>
          c.label.toLocaleLowerCase('es') ===
          received.value!.category.toLocaleLowerCase('es'),
      )?.id ||
      props.categories[0]?.id ||
      ''
  } catch (e) {
    error.value = (e as Error).message
  }
}
const duplicate = computed(
  () =>
    received.value &&
    props.events.some(
      (e) =>
        e.title === received.value!.title &&
        Date.parse(e.date) === Date.parse(received.value!.date),
    ),
)
onMounted(() => {
  if (props.initialLink) preview()
})
watch(includeNote, () => {
  output.value = ''
  status.value = ''
  error.value = ''
})
function makeLink() {
  error.value = ''
  status.value = ''
  try {
    output.value = encodeSharedEvent(
      props.event!,
      props.category!,
      window.location.origin,
      includeNote.value,
    )
    return output.value
  } catch (e) {
    error.value = (e as Error).message
    return ''
  }
}
async function copy() {
  const url = makeLink()
  if (!url) return
  try {
    await navigator.clipboard.writeText(url)
    status.value = 'Enlace copiado.'
  } catch {
    status.value = 'Selecciona y copia el enlace que aparece abajo.'
    await nextTick()
    linkField.value?.select()
  }
}
async function share() {
  const url = makeLink()
  if (!url) return
  if (!navigator.share) {
    await copy()
    return
  }
  try {
    await navigator.share({
      title: props.event!.title,
      text: 'Un momento para compartir contigo.',
      url,
    })
  } catch (e) {
    if ((e as Error).name !== 'AbortError')
      error.value = 'No se pudo abrir el menú. Puedes copiar el enlace.'
  }
}
async function importEvent() {
  if (!received.value || busy.value || duplicate.value) return
  if (!props.categories.some((c) => c.id === selectedCategory.value)) {
    error.value = 'Selecciona una categoría.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const data = received.value
    const saved = await props.saveEvent({
      id: createId(),
      title: data.title,
      date: data.date,
      note: data.note,
      category: selectedCategory.value,
      favorite: false,
      createdAt: Date.now(),
    })
    if (saved) emit('imported')
    else
      error.value =
        'No se pudo guardar. Puedes volver a intentarlo sin cerrar esta ventana.'
  } catch {
    error.value = 'No se pudo guardar el evento. Vuelve a intentarlo.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <dialog
    ref="dialog"
    class="modal transfer-modal"
    tabindex="-1"
    aria-labelledby="transfer-title"
    @close="close"
    @cancel="busy && $event.preventDefault()"
    @pointerdown="onBackdropPointerDown"
    @click="onBackdropClick"
  >
    <div class="modal-heading">
      <span class="eyebrow"><Share2 :size="15" /> MOMENTOS COMPARTIDOS</span
      ><button
        class="icon-button"
        aria-label="Cerrar compartir e importar"
        :disabled="busy"
        @click="close"
      >
        <X :size="21" />
      </button>
    </div>
    <h2 id="transfer-title">
      {{ event ? 'Comparte este momento.' : 'Un momento para ti.' }}
    </h2>
    <template v-if="event">
      <div class="transfer-preview">
        <h3>{{ event.title }}</h3>
        <p>{{ formatDate(event.date) }}</p>
      </div>
      <p>
        Enviarás una copia independiente. Los cambios posteriores no se
        sincronizan. Cualquier persona con el enlace podrá leer su contenido.
      </p>
      <label class="transfer-checkbox"
        ><input v-model="includeNote" type="checkbox" /> Incluir la nota del
        evento</label
      >
      <div class="transfer-actions">
        <button class="primary" @click="share">Compartir evento</button
        ><button class="secondary" @click="copy">Copiar enlace</button>
      </div>
      <label v-if="output" class="transfer-field"
        >Enlace para compartir<textarea
          ref="linkField"
          :value="output"
          readonly
          rows="3"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
      </label>
    </template>
    <template v-else>
      <p>
        Pega un enlace de Moment para ver el evento antes de guardarlo en esta
        aplicación.
      </p>
      <label class="transfer-field"
        >Enlace del evento<textarea
          v-model="link"
          :disabled="busy"
          rows="3"
          placeholder="Pega aquí el enlace compartido"
          @input="resetPreview"
        />
      </label>
      <button
        class="secondary"
        :disabled="busy || !link.trim()"
        @click="preview"
      >
        Ver evento
      </button>
      <div v-if="received" class="transfer-preview">
        <h3>{{ received.title }}</h3>
        <p>
          {{ formatDate(received.date) }} ·
          {{
            new Date(received.date).toLocaleTimeString('es', {
              hour: '2-digit',
              minute: '2-digit',
            })
          }}
        </p>
        <p>{{ received.category }}</p>
        <p v-if="received.note" class="transfer-note">{{ received.note }}</p>
        <label class="transfer-field"
          >Guardar en categoría<select
            v-model="selectedCategory"
            :disabled="busy"
          >
            <option v-for="c in categories" :key="c.id" :value="c.id">
              {{ c.label }}
            </option>
          </select></label
        >
        <p v-if="duplicate" role="status">
          Ya tienes un evento con este nombre y fecha.
        </p>
        <button
          class="primary"
          :disabled="busy || !!duplicate"
          @click="importEvent"
        >
          {{ busy ? 'Guardando…' : 'Guardar en mis eventos' }}
        </button>
      </div>
      <p>
        En iPhone, Safari y la app de inicio guardan sus datos por separado.
        Para tenerlo en la app instalada, abre su icono y usa «Importar evento»
        con este mismo enlace.
      </p>
    </template>
    <p v-if="error" class="transfer-error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
  </dialog>
</template>
