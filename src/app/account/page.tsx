import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { getMyProfile } from '@/features/account-profile/api/getMyProfile'
import { ProfileForm } from '@/features/account-profile/ui/ProfileForm'
import { getViewer } from '@/shared/lib/auth/getViewer'

export const metadata: Metadata = { title: 'Профіль' }

export default async function AccountPage() {
  // layout уже пустив лише залогіненого; getViewer у cache — повторного запиту немає
  const viewer = await getViewer()
  if (!viewer) redirect('/login?next=/account')

  const profile = await getMyProfile(viewer.userId)

  return (
    <div>
      <h1>Профіль</h1>
      {/* Email — з облікового запису Supabase, тут лише показ */}
      <p>Email: {viewer.email ?? '—'}</p>
      <ProfileForm fullName={profile.fullName} phone={profile.phone} />
    </div>
  )
}
