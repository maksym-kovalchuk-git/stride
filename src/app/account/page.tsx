import type { Metadata } from 'next'

import { getViewer } from '@/shared/lib/auth/getViewer'

export const metadata: Metadata = { title: 'Профіль' }

// Каркас: редагування імені й телефону — наступним етапом
export default async function AccountPage() {
  // layout уже пустив лише залогіненого; getViewer у cache — повторного запиту немає
  const viewer = await getViewer()

  return (
    <div>
      <h1>Профіль</h1>
      <p>Email: {viewer?.email ?? '—'}</p>
    </div>
  )
}
