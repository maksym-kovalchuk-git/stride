// Колір з довідника colors (0019, 0021). name — для показу, його можна міняти;
// slug — для адреси фільтра (?color=black), стабільний
export type Color = {
  id: string
  name: string
  slug: string
  hex: string | null
}
