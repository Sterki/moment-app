import type { CountdownEvent } from '../types/event'
import type { EventCategory } from '../types/category'

export interface SharedEvent {
  v: 1
  title: string
  date: string
  note: string
  category: string
}
const MAX_LINK = 12000
export function decodeSharedEvent(link: string, origin: string): SharedEvent {
  if (link.length > MAX_LINK) throw new Error('El enlace es demasiado largo.')
  let url: URL
  try {
    url = new URL(link)
  } catch {
    throw new Error('Pega un enlace completo de Moment.')
  }
  if (url.origin !== origin || url.pathname !== '/')
    throw new Error('El enlace no pertenece a Moment.')
  const data = new URLSearchParams(url.hash.slice(1)).get('evento')
  if (!data) throw new Error('Este enlace no contiene un evento.')
  let value: SharedEvent
  try {
    value = JSON.parse(data)
  } catch {
    throw new Error('El evento compartido no es válido.')
  }
  if (
    !value ||
    value.v !== 1 ||
    typeof value.title !== 'string' ||
    !value.title.trim() ||
    value.title.length > 120 ||
    typeof value.note !== 'string' ||
    value.note.length > 1000 ||
    typeof value.category !== 'string' ||
    value.category.length > 32 ||
    typeof value.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(
      value.date,
    ) ||
    !Number.isFinite(Date.parse(value.date))
  ) {
    throw new Error(
      'El evento compartido no es válido o supera los límites permitidos.',
    )
  }
  return {
    v: 1,
    title: value.title.trim(),
    date: new Date(value.date).toISOString(),
    note: value.note,
    category: value.category,
  }
}
export function encodeSharedEvent(
  event: CountdownEvent,
  category: EventCategory,
  origin: string,
  includeNote: boolean,
): string {
  const value: SharedEvent = {
    v: 1,
    title: event.title,
    date: new Date(event.date).toISOString(),
    note: includeNote ? event.note : '',
    category: category.label,
  }
  const url = new URL('/', origin)
  url.hash = new URLSearchParams({ evento: JSON.stringify(value) }).toString()
  const link = url.toString()
  decodeSharedEvent(link, origin)
  return link
}
