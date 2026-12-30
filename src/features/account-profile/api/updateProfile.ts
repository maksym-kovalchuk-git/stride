'use server'

import { revalidatePath } from 'next/cache'

import { getViewer } from '@/shared/lib/auth/getViewer'
import { createClient } from '@/shared/lib/supabase/server'

import { profileSchema, type ProfileActionState } from '../model/profileForm'

// Ім'я й телефон покупця. Серверний клієнт із сесією: RLS пускає лише до свого рядка,
// а привілеї (0013) — лише до full_name і phone; role так не змінити.
// Журнал пише тригер audit_profiles (0026): profile_updated з назвами полів, без значень
export async function updateProfile(_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const viewer = await getViewer()
  if (!viewer) return { kind: 'error', message: 'Сесія завершилась. Увійдіть ще раз.' }

  const parsed = profileSchema.safeParse({
    fullName: formData.get('fullName') ?? '',
    phone: formData.get('phone') ?? '',
  })
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone })
    .eq('id', viewer.userId)
    .select('id')

  if (error) {
    console.error('updateProfile: update failed', error)
    return { kind: 'error', message: 'Не вдалося зберегти. Спробуйте ще раз.' }
  }
  // Рівно один рядок: 0 — профілю немає або RLS не пустила, і без перевірки це виглядало б як успіх
  if (data.length !== 1) {
    console.error('updateProfile: expected one updated row', { userId: viewer.userId, rows: data.length })
    return { kind: 'error', message: 'Не вдалося зберегти. Спробуйте ще раз.' }
  }

  revalidatePath('/account')
  return { kind: 'ok' }
}
