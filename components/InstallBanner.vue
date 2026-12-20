<script setup lang="ts">
import { Smartphone, X } from 'lucide-vue-next'
interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const standalone = ref(true)
const mobile = ref(false)
const ios = ref(false)
const dismissed = ref(true)
const instructions = ref(false)
const pending = shallowRef<InstallPrompt>()
const busy = ref(false)
const dialog = ref<HTMLDialogElement>()
const { onBackdropPointerDown, onBackdropClick } = useModalDialog(
  dialog,
  () => {
    instructions.value = false
  },
)
let media: MediaQueryList | undefined
function updateDisplay() {
  standalone.value =
    !!(navigator as Navigator & { standalone?: boolean }).standalone ||
    !!media?.matches
}
function beforeInstall(event: Event) {
  event.preventDefault()
  pending.value = event as InstallPrompt
}
function installed() {
  standalone.value = true
  pending.value = undefined
  instructions.value = false
}
function dismiss() {
  dismissed.value = true
  try {
    localStorage.setItem(
      'moment.install-dismissed-until',
      String(Date.now() + 7 * 86400000),
    )
  } catch {
    /* The banner can still be dismissed for this visit. */
  }
}
onMounted(() => {
  ios.value =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  mobile.value = ios.value || /Android/.test(navigator.userAgent)
  media = window.matchMedia('(display-mode: standalone)')
  updateDisplay()
  try {
    dismissed.value =
      Number(localStorage.getItem('moment.install-dismissed-until')) >
      Date.now()
  } catch {
    dismissed.value = false
  }
  media.addEventListener('change', updateDisplay)
  window.addEventListener('beforeinstallprompt', beforeInstall)
  window.addEventListener('appinstalled', installed)
})
onUnmounted(() => {
  media?.removeEventListener('change', updateDisplay)
  window.removeEventListener('beforeinstallprompt', beforeInstall)
  window.removeEventListener('appinstalled', installed)
})
async function install() {
  if (ios.value || !pending.value) {
    instructions.value = true
    return
  }
  const prompt = pending.value
  pending.value = undefined
  busy.value = true
  try {
    await prompt.prompt()
    if ((await prompt.userChoice).outcome === 'accepted') dismissed.value = true
  } catch {
    instructions.value = true
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <aside
    v-if="mobile && !standalone && !dismissed"
    class="install-banner"
    aria-label="Añadir Moment a inicio"
  >
    <span class="install-mark"
      ><Smartphone :size="18" aria-hidden="true"
    /></span>
    <strong>Moment en tu inicio</strong>
    <button
      class="install-action"
      aria-label="Añadir a inicio"
      :disabled="busy"
      @click="install"
    >
      Añadir</button
    ><button
      class="icon-button install-dismiss"
      aria-label="Recordar instalación más adelante"
      @click="dismiss"
    >
      <X :size="19" />
    </button>
  </aside>
  <dialog
    v-if="instructions"
    ref="dialog"
    class="modal transfer-modal"
    tabindex="-1"
    aria-labelledby="install-title"
    @close="instructions = false"
    @pointerdown="onBackdropPointerDown"
    @click="onBackdropClick"
  >
    <div class="modal-heading">
      <span class="eyebrow">MOMENT EN TU INICIO</span
      ><button
        class="icon-button"
        aria-label="Cerrar instrucciones de instalación"
        @click="instructions = false"
      >
        <X :size="21" />
      </button>
    </div>
    <h2 id="install-title">Tu próximo momento, más cerca.</h2>
    <ol v-if="ios">
      <li>
        Abre esta página en Safari si estás dentro de WhatsApp u otra
        aplicación.
      </li>
      <li>Abre el menú de Safari y pulsa Compartir.</li>
      <li>Elige «Añadir a pantalla de inicio».</li>
      <li>
        Si aparece «Abrir como app web», mantenlo activado y pulsa Añadir.
      </li>
    </ol>
    <ol v-else>
      <li>Abre esta página en tu navegador habitual, como Chrome.</li>
      <li>Abre el menú del navegador.</li>
      <li>
        Elige «Instalar aplicación» o «Añadir a pantalla de inicio», si está
        disponible.
      </li>
    </ol>
    <p>El navegador te pedirá confirmar la instalación.</p>
    <p v-if="ios">
      Los eventos guardados en Safari no se transfieren automáticamente a la app
      instalada. Para llevarte un evento, comparte su enlace y pégalo en
      «Importar evento» al abrir Moment desde su icono.
    </p>
    <button class="primary" @click="instructions = false">Entendido</button>
  </dialog>
</template>
