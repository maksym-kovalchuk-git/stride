// Select сторінки товару (getProductBySlug). Каталог читає view catalog_cards (0028).
// Варіанти — явним списком, а не product_variants(*): після 0022 * однаково не дасть текстового
// color, а вітрина не має тягнути колонки, яких не показує. Колір — рядком довідника через color_id.
// Фото — теж явним списком (після 0023 url немає, адреса будується з storage_path)
export const PRODUCT_WITH_RELATIONS_SELECT = `
  *,
  brand:brands(*),
  category:categories(*),
  images:product_images(id, color_id, storage_path, position),
  variants:product_variants(id, product_id, size, sku, stock, price_override, color:colors(id, name, slug, hex))
`
