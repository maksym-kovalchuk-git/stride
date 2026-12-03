import 'server-only'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import type { StockMovementKind } from '../model/stockForm'

export type StockMovement = {
  id: number
  createdAt: string
  kind: StockMovementKind
  delta: number
  stockAfter: number
  reason: string | null
  // null — користувача видалено (on delete set null)
  changedBy: string | null
  // Ім'я з profiles; null — профіль без імені або імена не завантажились
  changedByName: string | null
}

type MovementRow = {
  id: number
  created_at: string
  kind: StockMovementKind
  delta: number
  stock_after: number
  reason: string | null
  changed_by: string | null
}

const LIMIT = 50

// Останні рухи складу варіанта, новіші зверху. id — друге сортування: рухи в одну мить
// (два швидкі натискання) інакше могли б помінятися місцями, і «залишок після» читався б неправильно
export async function getStockMovements(variantId: string): Promise<StockMovement[]> {
  const admin = await requireAdmin()
  if (!admin) throw new Error('getStockMovements: admin required')
  const { supabase } = admin

  const { data, error } = await supabase
    .from('stock_movements')
    .select('id, created_at, kind, delta, stock_after, reason, changed_by')
    .eq('variant_id', variantId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(LIMIT)

  if (error) {
    console.error('getStockMovements: failed to load movements', error)
    throw new Error('Failed to load stock movements')
  }
  const rows = (data ?? []) as MovementRow[]

  // Як в історії статусів замовлення: changed_by посилається на auth.users, а не на profiles,
  // тож ім'я — окремим запитом (адмін читає всі профілі, 0002)
  const ids = [...new Set(rows.map((row) => row.changed_by).filter((id): id is string => id !== null))]
  const names = new Map<string, string | null>()
  if (ids.length > 0) {
    const profiles = await supabase.from('profiles').select('id, full_name').in('id', ids)
    if (profiles.error) {
      // Імена допоміжні: без них журнал однаково корисний, покажемо id
      console.error('getStockMovements: failed to load profiles', profiles.error)
    }
    for (const profile of (profiles.data as { id: string; full_name: string | null }[] | null) ?? []) {
      names.set(profile.id, profile.full_name)
    }
  }

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    kind: row.kind,
    delta: row.delta,
    stockAfter: row.stock_after,
    reason: row.reason,
    changedBy: row.changed_by,
    changedByName: row.changed_by === null ? null : (names.get(row.changed_by) ?? null),
  }))
}

export const STOCK_MOVEMENTS_LIMIT = LIMIT
