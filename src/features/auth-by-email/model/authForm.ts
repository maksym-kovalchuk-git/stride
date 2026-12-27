import { z } from 'zod'

// Email — без пробілів і малими літерами: Supabase однаково порівнює без урахування регістру,
// а в журналі login_failed одна адреса не розпадеться на кілька написань
const email = z.string().trim().toLowerCase().pipe(z.email('Вкажіть коректний email.'))

// 72 — межа bcrypt: довший пароль Supabase однаково обріже
const PASSWORD_MAX = 72
// Мінімум Supabase Auth за замовчуванням
export const PASSWORD_MIN = 6

export const signInSchema = z.object({
  email,
  // Довжину при вході не перевіряємо: старий пароль міг бути створений за іншими правилами
  password: z.string().min(1, 'Вкажіть пароль.').max(PASSWORD_MAX, 'Пароль задовгий.'),
})

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Вкажіть ім'я.").max(100, "Ім'я задовге (до 100 символів)."),
  email,
  password: z
    .string()
    .min(PASSWORD_MIN, `Пароль — щонайменше ${PASSWORD_MIN} символів.`)
    .max(PASSWORD_MAX, `Пароль — не більше ${PASSWORD_MAX} символів.`),
})

// Результат серверної дії для useActionState. Тип живе тут, бо файл з 'use server'
// може експортувати лише async-функції.
// info — реєстрація пройшла, але потрібне підтвердження email (сесії ще немає)
export type AuthActionState =
  | { kind: 'idle' }
  | { kind: 'error'; message: string }
  | { kind: 'info'; message: string }
