import { expect, test } from 'vitest'
import { numberedItems } from '@/lib/rich'

test('numbered lines become items', () => {
  expect(numberedItems('1. first\n2. second\n3. third')).toEqual(['first', 'second', 'third'])
})

test('a line without a number joins the item above', () => {
  expect(numberedItems('1. first\n   more of it\n2. second')).toEqual(['first more of it', 'second'])
})
