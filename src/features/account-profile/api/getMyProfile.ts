import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

export type MyProfile = { fullName: string | null; phone: string | null }

// Свій рядок profiles — під RLS ("Users can view own profile"). Збій бази — виняток
// (помилка сторінки): інакше форма показала б порожні поля, і збереження стерло б дані
export async function getMyProfile(userId: string): Promise<MyProfile> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('profiles').select('full_name, phone').eq('id', userId).maybeSingle()
  if (error) {
    console.error('getMyProfile: failed to load profile', error)
    throw new Error('Failed to load profile')
  }
  return { fullName: data?.full_name ?? null, phone: data?.phone ?? null }
}
