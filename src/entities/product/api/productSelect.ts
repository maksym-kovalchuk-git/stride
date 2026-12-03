// Спільний select для getProducts і getProductBySlug.
// Варіанти — явним списком, а не product_variants(*): після 0022 * однаково не дасть текстового
// color, а вітрина не має тягнути колонки, яких не показує. Колір — рядком довідника через color_id
export const PRODUCT_WITH_RELATIONS_SELECT = `
  *,
  brand:brands(*),
  category:categories(*),
  images:product_images(*),
  variants:product_variants(id, product_id, size, sku, stock, price_override, color:colors(id, name, slug, hex))
`
