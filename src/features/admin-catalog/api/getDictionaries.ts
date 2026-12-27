import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

import type { DictionaryEntry, DictionaryKind } from '../model/dictionaryForm'

type Row = { id: string; name: string; slug: string; hex?: string | null }

// Усі три довідники за назвою. Таблиці публічні на читання (0001, 0019); записів —
// десятки, тож ліміт PostgREST у 1000 рядків тут не загрожує
export async function getDictionaries(): Promise<Record<DictionaryKind, DictionaryEntry[]>> {
  const supabase = await createClient()
  const [brands, categories, colors] = await Promise.all([
    supabase.from('brands').select('id, name, slug').order('name'),
    supabase.from('categories').select('id, name, slug').order('name'),
    supabase.from('colors').select('id, name, slug, hex').order('name'),
  ])

  const error = brands.error ?? categories.error ?? colors.error
  if (error) {
    console.error('getDictionaries: failed to load', error)
    throw new Error('Failed to load brands, categories and colors')
  }

  const toEntries = (rows: Row[] | null): DictionaryEntry[] =>
    (rows ?? []).map((row) => ({ id: row.id, name: row.name, slug: row.slug, hex: row.hex ?? null }))

  return {
    brands: toEntries(brands.data as Row[] | null),
    categories: toEntries(categories.data as Row[] | null),
    colors: toEntries(colors.data as Row[] | null),
  }
}
