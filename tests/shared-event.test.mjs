import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeSharedEvent, decodeSharedEvent } from '../utils/sharedEvent.ts'
const origin = 'https://moment.example'
const event = {
  id: 'private-id',
  title: 'Cumpleaños 🎉 de Lucía',
  date: '2030-12-15T12:00:00+01:00',
  category: 'private-category-id',
  note: 'Una sorpresa',
  favorite: true,
  createdAt: 123,
}
const category = {
  id: 'private-category-id',
  label: 'Trabajo',
  emoji: 'work',
  color: 'sage',
}
test('round trips Unicode and the instant without sharing private metadata or notes by default', () => {
  const link = encodeSharedEvent(event, category, origin, false)
  assert.equal(new URL(link).search, '')
  const data = decodeSharedEvent(link, origin)
  assert.deepEqual(data, {
    v: 1,
    title: event.title,
    date: '2030-12-15T11:00:00.000Z',
    category: 'Trabajo',
    note: '',
  })
  assert.equal(link.includes('private-id'), false)
  assert.equal('favorite' in data, false)
  assert.equal(
    decodeSharedEvent(encodeSharedEvent(event, category, origin, true), origin)
      .note,
    event.note,
  )
})
test('rejects foreign origins, paths, malformed, oversized and unsupported payloads', () => {
  const valid = encodeSharedEvent(event, category, origin, false)
  for (const link of [
    valid.replace(origin, 'https://other.example'),
    valid.replace('/#', '/other#'),
    'garbage',
    origin + '/#evento=invalid',
    origin + '/#evento=' + 'a'.repeat(12000),
  ])
    assert.throws(() => decodeSharedEvent(link, origin))
  const payload = decodeSharedEvent(valid, origin)
  for (const change of [
    { v: 2 },
    { title: '' },
    { title: 'x'.repeat(121) },
    { date: '2030-12-15T12:00' },
    { date: 'invalid' },
    { note: null },
    { category: {} },
    { note: 'x'.repeat(1001) },
  ]) {
    const link =
      origin +
      '/#' +
      new URLSearchParams({ evento: JSON.stringify({ ...payload, ...change }) })
    assert.throws(() => decodeSharedEvent(link, origin))
  }
})
