'use server'

import { redirect } from 'next/navigation'

import { logAuthEvent } from '@/shared/lib/audit/logAuthEvent'
import { isLoginThrottled } from '@/shared/lib/audit/loginThrottle'
import { safeRedirectPath } from '@/shared/lib/safeRedirect'
import { createClient } from '@/shared/lib/supabase/server'

import { signInSchema, signUpSchema, type AuthActionState } from '../model/authForm'

// Вхід і реєстрація на сервері — щоб кожна спроба потрапила в audit_log (0026).
// Серверний клієнт з cookies: Supabase сам запише сесію в cookies відповіді.
// Журнал пише logAuthEvent адмін-клієнтом; його збій вхід не ламає.
// redirect кидає виняток, тож він останній і поза try/catch

const RATE_LIMITED = 'Забагато спроб. Спробуйте за кілька хвилин.'

// Коди AuthError (auth-js error-codes). Невідомий код — загальне повідомлення й лог
const SIGN_IN_ERRORS: Record<string, string> = {
  invalid_credentials: 'Невірний email або пароль.',
  email_not_confirmed: 'Підтвердіть email: посилання надіслано в листі після реєстрації.',
  over_request_rate_limit: RATE_LIMITED,
}

const SIGN_UP_ERRORS: Record<string, string> = {
  user_already_exists: 'Цей email уже зареєстровано. Увійдіть.',
  email_exists: 'Цей email уже зареєстровано. Увійдіть.',
  weak_password: 'Пароль занадто простий. Додайте літери, цифри чи символи.',
  email_address_invalid: 'Цей email не підходить для реєстрації.',
  signup_disabled: 'Реєстрацію тимчасово вимкнено.',
  over_request_rate_limit: RATE_LIMITED,
  over_email_send_rate_limit: RATE_LIMITED,
}

function firstIssue(error: { issues: { message: string }[] }): AuthActionState {
  return { kind: 'error', message: error.issues[0]?.message ?? 'Некоректні дані.' }
}

export async function signIn(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) return firstIssue(parsed.error)
  const { email, password } = parsed.data

  // До Supabase: його ліміт рахує за IP, а для нього всі покупці — IP сервера (loginThrottle.ts)
  if (await isLoginThrottled(email)) {
    await logAuthEvent({ action: 'login_failed', userId: null, changes: { email, reason: 'rate_limited' } })
    return { kind: 'error', message: RATE_LIMITED }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const code = error.code ?? 'unknown'
    // Хто намагався, невідомо — лише email і причина. Пароля в журналі немає
    await logAuthEvent({ action: 'login_failed', userId: null, changes: { email, reason: code } })
    if (Object.hasOwn(SIGN_IN_ERRORS, code)) return { kind: 'error', message: SIGN_IN_ERRORS[code] }
    console.error('signIn: unexpected auth error', error)
    return { kind: 'error', message: 'Не вдалося увійти. Спробуйте ще раз.' }
  }

  await logAuthEvent({ action: 'login', userId: data.user.id, changes: { provider: 'email' } })
  // next з прихованого поля форми — його може підробити будь-хто, тож лише внутрішній шлях
  redirect(safeRedirectPath(formData.get('next')))
}

export async function signUp(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) return firstIssue(parsed.error)
  const { fullName, email, password } = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // full_name піде в тригер handle_new_user (0001) і стане profiles.full_name
    options: { data: { full_name: fullName } },
  })

  if (error) {
    const code = error.code ?? 'unknown'
    if (Object.hasOwn(SIGN_UP_ERRORS, code)) return { kind: 'error', message: SIGN_UP_ERRORS[code] }
    console.error('signUp: unexpected auth error', error)
    return { kind: 'error', message: 'Не вдалося зареєструватись. Спробуйте ще раз.' }
  }

  // З увімкненим підтвердженням email Supabase на вже зайнятий email не дає помилки, а повертає
  // користувача без identities (щоб не видавати, які адреси зареєстровані). Справжньої
  // реєстрації не було — не журналюємо, а відповідь та сама, що й для нової адреси
  const isNewUser = (data.user?.identities?.length ?? 0) > 0
  if (data.user && isNewUser) {
    await logAuthEvent({ action: 'signup', userId: data.user.id, changes: { provider: 'email' } })
  }

  // Сесії немає — проєкт вимагає підтвердити email
  if (!data.session) {
    return { kind: 'info', message: 'Майже готово: підтвердіть email за посиланням у листі.' }
  }
  redirect('/')
}
