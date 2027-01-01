import { expect, test } from 'vitest'
import { helpVersions } from './helpVersions.ts'

const items = (mouse = 'クリックで開く', both = '全部開く', icon = 'tap') => `
  <ul class="items">
    <li class="for-mouse"><span data-icon="click"></span>${mouse}</li>
    <li class="for-touch"><span data-icon="${icon}"></span>押して開く</li>
    <li><span data-icon="trophy"></span>${both}</li>
  </ul>`
const [mouse, touch] = helpVersions(items())

test('文か絵が変わると、目印が変わる', () => {
  const changed = helpVersions(items(undefined, '旗を立てる'))
  expect(changed[0]).not.toBe(mouse)
  expect(changed[1]).not.toBe(touch)
  expect(helpVersions(items(undefined, undefined, 'drag'))[1]).not.toBe(touch)
})

test('その端末に出ない説明だけが変わったときは、目印が変わらない', () => {
  const changed = helpVersions(items('スペースキーで開く'))
  expect(changed[0]).not.toBe(mouse)
  expect(changed[1]).toBe(touch)
})

test('書き方や見た目だけを変えたときは、目印が変わらない', () => {
  const tidied = items().replace(/\n\s*/g, '').replace('class="items"', 'class="items two"').replace('<li><', '<li class="wide"><')
  expect(helpVersions(tidied)).toEqual([mouse, touch])
})
