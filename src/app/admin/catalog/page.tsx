import { getDictionaries } from '@/features/admin-catalog/api/getDictionaries'
import { DICTIONARY_KINDS, DICTIONARY_TITLES } from '@/features/admin-catalog/model/dictionaryForm'
import { AddEntryForm } from '@/features/admin-catalog/ui/AddEntryForm'
import { EntryRow } from '@/features/admin-catalog/ui/EntryRow'

// Довідники каталогу: бренди, категорії, кольори. Додавання, перейменування й видалення;
// slug після створення не змінюється (він в адресах фільтрів, 0025), а запис, що десь
// використовується, не видалить зовнішній ключ.
// Доступ — layout адмінки (requireAdmin), запис — під RLS
export default async function AdminCatalogPage() {
  const dictionaries = await getDictionaries()

  return (
    <div>
      <h1>Довідники</h1>
      {DICTIONARY_KINDS.map((kind) => (
        <section key={kind} style={{ marginBottom: 32 }}>
          <h2>{DICTIONARY_TITLES[kind]}</h2>
          {dictionaries[kind].length === 0 ? (
            <p>Поки порожньо.</p>
          ) : (
            dictionaries[kind].map((entry) => <EntryRow key={entry.id} kind={kind} entry={entry} />)
          )}
          <h3 style={{ marginTop: 16 }}>Додати</h3>
          <AddEntryForm kind={kind} />
        </section>
      ))}
    </div>
  )
}
