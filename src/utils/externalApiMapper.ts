import type {
  CategoryKey,
  ExternalApiFieldMap,
  ExternalApiPreset,
  ExternalApiPricingRule,
  ExternalApiSource,
  ExternalMappedProductPreview,
  Product,
} from '../types/store';

export const CATEGORY_LABELS_MAP: Record<CategoryKey, string> = {
  women: 'پوشاک زنانه',
  men: 'پوشاک مردانه',
  'bags-shoes': 'کیف و کفش',
  accessories: 'اکسسوری لوکس',
};

export const EXTERNAL_API_PRESETS: Record<
  ExternalApiPreset,
  {
    label: string;
    sampleUrl: string;
    fieldMap: ExternalApiFieldMap;
    defaultMultiplier: number;
  }
> = {
  woocommerce: {
    label: 'ووکامرس (WooCommerce REST / Store API)',
    sampleUrl: 'https://example-shop.com/wp-json/wc/store/v1/products',
    fieldMap: {
      itemsPath: '',
      idPath: 'id',
      namePath: 'name',
      subtitlePath: 'short_description',
      descriptionPath: 'description',
      pricePath: 'prices.price',
      originalPricePath: 'prices.regular_price',
      imagePath: 'images.0.src',
      galleryPath: 'images',
      categoryPath: 'categories.0.name',
      stockPath: 'is_in_stock',
      skuPath: 'sku',
    },
    defaultMultiplier: 1,
  },
  shopify: {
    label: 'شاپیفای (Shopify JSON Feed)',
    sampleUrl: 'https://example-store.com/products.json',
    fieldMap: {
      itemsPath: 'products',
      idPath: 'id',
      namePath: 'title',
      subtitlePath: 'product_type',
      descriptionPath: 'body_html',
      pricePath: 'variants.0.price',
      originalPricePath: 'variants.0.compare_at_price',
      imagePath: 'images.0.src',
      galleryPath: 'images',
      categoryPath: 'product_type',
      stockPath: 'variants.0.available',
      skuPath: 'variants.0.sku',
    },
    defaultMultiplier: 65000,
  },
  dummyjson: {
    label: 'فروشگاه استاندارد DummyJSON',
    sampleUrl: 'https://dummyjson.com/products?limit=12',
    fieldMap: {
      itemsPath: 'products',
      idPath: 'id',
      namePath: 'title',
      subtitlePath: 'brand',
      descriptionPath: 'description',
      pricePath: 'price',
      originalPricePath: '',
      imagePath: 'thumbnail',
      galleryPath: 'images',
      categoryPath: 'category',
      stockPath: 'stock',
      skuPath: 'sku',
    },
    defaultMultiplier: 65000,
  },
  fakestore: {
    label: 'FakeStore REST API',
    sampleUrl: 'https://fakestoreapi.com/products',
    fieldMap: {
      itemsPath: '',
      idPath: 'id',
      namePath: 'title',
      subtitlePath: 'category',
      descriptionPath: 'description',
      pricePath: 'price',
      originalPricePath: '',
      imagePath: 'image',
      galleryPath: '',
      categoryPath: 'category',
      stockPath: '',
      skuPath: '',
    },
    defaultMultiplier: 65000,
  },
  custom: {
    label: 'سایت یا API سفارشی (Custom JSON)',
    sampleUrl: 'https://api.example.com/v1/products',
    fieldMap: {
      itemsPath: 'items',
      idPath: 'id',
      namePath: 'title',
      subtitlePath: 'subtitle',
      descriptionPath: 'description',
      pricePath: 'price',
      originalPricePath: 'originalPrice',
      imagePath: 'image',
      galleryPath: 'gallery',
      categoryPath: 'category',
      stockPath: 'stock',
      skuPath: 'sku',
    },
    defaultMultiplier: 1,
  },
};

function isIpv4Private(host: string): boolean {
  const parts = host.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (clean.startsWith('::ffff:')) {
    return isIpv4Private(clean.slice(7));
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return isIpv4Private(clean);
  }
  if (clean === '::1' || clean === '::') return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80')) return true;
  return false;
}

export function validateExternalApiUrl(
  rawUrl: string
): { ok: true; parsed: URL } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'آدرس API نمی‌تواند خالی باشد.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'فرمت آدرس API معتبر نیست. مثال: https://api.example.com/products' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'فقط پروتکل‌های http و https برای اتصال API مجاز هستند.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateIpAddress(host)
  ) {
    return {
      ok: false,
      error: 'اتصال به آدرس‌های داخلی شبکه یا localhost به دلایل امنیتی مسدود است.',
    };
  }
  return { ok: true, parsed };
}

export function stripHtmlTags(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getByDotPath(obj: unknown, dotPath?: string): unknown {
  if (!dotPath || !dotPath.trim() || obj === null || obj === undefined) return undefined;
  const parts = dotPath
    .trim()
    .split('.')
    .map((p) => p.trim())
    .filter(Boolean);
  let curr: unknown = obj;
  for (const part of parts) {
    if (curr === null || curr === undefined) return undefined;
    if (Array.isArray(curr)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= curr.length) return undefined;
      curr = curr[idx];
    } else if (typeof curr === 'object') {
      curr = (curr as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return curr;
}

export function extractArrayByDotPath(
  payload: unknown,
  itemsPath?: string
): Record<string, unknown>[] {
  if (itemsPath && itemsPath.trim()) {
    const targeted = getByDotPath(payload, itemsPath);
    if (Array.isArray(targeted)) {
      return targeted.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    }
  }
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    for (const candidate of ['products', 'items', 'data', 'results', 'records']) {
      const val = record[candidate];
      if (Array.isArray(val)) {
        return val.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
      }
    }
  }
  return [];
}

function parseNumericPrice(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val
      .replace(/[٬,]/g, '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[^\d.-]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function roundToNearestAmount(
  amount: number,
  nearest: ExternalApiPricingRule['roundToNearest']
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (!nearest || nearest <= 0) return Math.round(amount);
  return Math.max(nearest, Math.round(amount / nearest) * nearest);
}

export function computeMappedPricing(
  rawPrice: number,
  rawOriginalPrice: number | undefined,
  rule: ExternalApiPricingRule
): {
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rawConverted: number;
} {
  const multiplier = Number.isFinite(rule.currencyMultiplier) && rule.currencyMultiplier > 0
    ? rule.currencyMultiplier
    : 1;
  const markupPercent = Number.isFinite(rule.markupPercent) ? rule.markupPercent : 0;
  const fixedMarkup = Number.isFinite(rule.fixedMarkup) ? rule.fixedMarkup : 0;
  const discountPercent = Math.min(95, Math.max(0, Number(rule.discountPercent) || 0));

  const rawConverted = Math.max(0, rawPrice * multiplier);
  const markedUp = Math.max(0, rawConverted * (1 + markupPercent / 100) + fixedMarkup);

  if (discountPercent > 0) {
    const origRounded = roundToNearestAmount(markedUp, rule.roundToNearest);
    const saleRounded = roundToNearestAmount(markedUp * (1 - discountPercent / 100), rule.roundToNearest);
    const finalSale = Math.min(origRounded, saleRounded);
    const computedPct =
      origRounded > finalSale && origRounded > 0
        ? Math.round(((origRounded - finalSale) / origRounded) * 100)
        : discountPercent;
    return {
      price: finalSale,
      originalPrice: origRounded > finalSale ? origRounded : undefined,
      discountPercent: origRounded > finalSale ? computedPct : undefined,
      rawConverted,
    };
  }

  const finalPrice = roundToNearestAmount(markedUp, rule.roundToNearest);
  if (rawOriginalPrice && rawOriginalPrice > rawPrice) {
    const origMarkedUp = Math.max(
      0,
      rawOriginalPrice * multiplier * (1 + markupPercent / 100) + fixedMarkup
    );
    const origRounded = roundToNearestAmount(origMarkedUp, rule.roundToNearest);
    if (origRounded > finalPrice) {
      return {
        price: finalPrice,
        originalPrice: origRounded,
        discountPercent: Math.round(((origRounded - finalPrice) / origRounded) * 100),
        rawConverted,
      };
    }
  }

  return {
    price: finalPrice,
    rawConverted,
  };
}

function inferCategory(rawCategory: unknown, fallback: CategoryKey): CategoryKey {
  const text = stripHtmlTags(rawCategory).toLowerCase();
  if (!text) return fallback;
  if (/watch|jewel|accessor|sunglass|belt|ساعت|اکسسوری|گردنبند|دستبند/.test(text)) return 'accessories';
  if (/shoe|sneaker|bag|leather|heel|کفش|کیف|بوت/.test(text)) return 'bags-shoes';
  if (/woman|women|dress|blouse|skirt|زنانه|مانتو|شومیز/.test(text)) return 'women';
  if (/\bman\b|\bmen\b|mens|shirt|مردانه|پیراهن/.test(text)) return 'men';
  return fallback;
}

function isSafeImageSrc(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

function extractGallery(rawGallery: unknown, mainImg: string): string[] {
  const out: string[] = mainImg ? [mainImg] : [];
  if (Array.isArray(rawGallery)) {
    for (const item of rawGallery) {
      const candidate =
        typeof item === 'string'
          ? item
          : item && typeof item === 'object'
            ? String((item as Record<string, unknown>).src || (item as Record<string, unknown>).url || '')
            : '';
      if (isSafeImageSrc(candidate) && !out.includes(candidate)) {
        out.push(candidate);
      }
    }
  }
  return out;
}

export function mapExternalItemsToProducts(
  payload: unknown,
  source: ExternalApiSource,
  existingProducts: Product[] = []
): ExternalMappedProductPreview[] {
  const rawItems = extractArrayByDotPath(payload, source.fieldMap.itemsPath);
  const existingKeys = new Set(
    existingProducts
      .filter((p) => p.externalSourceId === source.id && p.externalProductId)
      .map((p) => p.externalProductId!)
  );

  return rawItems.map((item, idx) => {
    const rawId = getByDotPath(item, source.fieldMap.idPath);
    const externalId = String(rawId ?? idx + 1).trim() || `ext-${idx + 1}`;
    const name =
      stripHtmlTags(getByDotPath(item, source.fieldMap.namePath)) ||
      `محصول خارجی ${externalId}`;
    const subtitleRaw = stripHtmlTags(getByDotPath(item, source.fieldMap.subtitlePath));
    const descRaw = stripHtmlTags(getByDotPath(item, source.fieldMap.descriptionPath));
    const subtitle = subtitleRaw || (descRaw ? descRaw.slice(0, 95) : `واردشده از ${source.name}`);
    const description = descRaw || subtitle;

    const rawPrice = parseNumericPrice(getByDotPath(item, source.fieldMap.pricePath));
    const rawOrig = source.fieldMap.originalPricePath
      ? parseNumericPrice(getByDotPath(item, source.fieldMap.originalPricePath))
      : 0;

    const pricing = computeMappedPricing(
      rawPrice,
      rawOrig > 0 ? rawOrig : undefined,
      source.pricingRule
    );

    const rawImageVal = getByDotPath(item, source.fieldMap.imagePath);
    const image = isSafeImageSrc(rawImageVal) ? rawImageVal.trim() : '';
    const gallery = extractGallery(
      getByDotPath(item, source.fieldMap.galleryPath),
      image
    );

    const rawCat = getByDotPath(item, source.fieldMap.categoryPath);
    const category = inferCategory(rawCat, source.defaultCategory);

    const rawStockVal = getByDotPath(item, source.fieldMap.stockPath);
    let stockCount = 10;
    if (typeof rawStockVal === 'boolean') {
      stockCount = rawStockVal ? 10 : 0;
    } else if (typeof rawStockVal === 'number' && Number.isFinite(rawStockVal)) {
      stockCount = Math.max(0, Math.floor(rawStockVal));
    } else if (typeof rawStockVal === 'string' && rawStockVal.trim() !== '') {
      const n = Number(rawStockVal);
      if (Number.isFinite(n)) stockCount = Math.max(0, Math.floor(n));
    }

    const rawSku = stripHtmlTags(getByDotPath(item, source.fieldMap.skuPath));
    const sku = rawSku || `EXT-${source.id.slice(-4).toUpperCase()}-${externalId}`;

    return {
      externalId,
      sku,
      name,
      subtitle,
      description,
      rawPrice,
      rawOriginalPrice: rawOrig > 0 ? rawOrig : undefined,
      price: pricing.price,
      originalPrice: pricing.originalPrice,
      discountPercent: pricing.discountPercent,
      image,
      gallery,
      category,
      categoryLabel: CATEGORY_LABELS_MAP[category],
      stockCount,
      publishStatus: source.defaultPublishStatus,
      selected: true,
      alreadyImported: existingKeys.has(externalId),
    };
  });
}

export function buildStoreProductFromMappedItem(
  item: ExternalMappedProductPreview,
  source: ExternalApiSource,
  existingProduct?: Product
): Product {
  const safeId =
    existingProduct?.id ||
    `ext-${source.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${item.externalId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const colors = existingProduct?.colors?.length
    ? existingProduct.colors
    : [
        { key: 'navy' as const, label: 'سرمه‌ای', hex: '#142542' },
        { key: 'cream' as const, label: 'کرم', hex: '#F3EAD9' },
      ];
  const sizes = existingProduct?.sizes?.length ? existingProduct.sizes : ['Free', 'S', 'M', 'L'];
  const perVariantStock = Math.max(0, Math.ceil(item.stockCount / Math.max(1, sizes.length)));
  const variantStock: Record<string, number> = {};
  for (const col of colors) {
    for (const sz of sizes) {
      variantStock[`${col.key}__${sz}`] = col.key === colors[0].key ? perVariantStock : Math.floor(perVariantStock / 2);
    }
  }
  const finalPrice = existingProduct?.manualPriceLocked ? existingProduct.price : item.price;
  const finalOriginalPrice = existingProduct?.manualPriceLocked
    ? existingProduct.originalPrice
    : item.originalPrice;
  const finalDiscountPercent = existingProduct?.manualPriceLocked
    ? existingProduct.discountPercent
    : item.discountPercent;

  return {
    ...(existingProduct || {}),
    id: safeId,
    sku: item.sku || existingProduct?.sku || `EXT-${item.externalId}`,
    slug: existingProduct?.slug || safeId.toLowerCase(),
    name: item.name,
    subtitle: item.subtitle,
    category: item.category,
    categoryLabel: CATEGORY_LABELS_MAP[item.category],
    price: finalPrice,
    originalPrice: finalOriginalPrice,
    discountPercent: finalDiscountPercent,
    rating: existingProduct?.rating ?? 4.9,
    reviewCount: existingProduct?.reviewCount ?? 0,
    salesCount: existingProduct?.salesCount ?? 0,
    viewCount: existingProduct?.viewCount ?? 0,
    inStock: item.stockCount > 0,
    publishStatus: item.stockCount <= 0 && item.publishStatus === 'published' ? 'out_of_stock' : item.publishStatus,
    image: item.image || existingProduct?.image,
    imageAlt: item.name,
    gallery: item.gallery.length > 0 ? item.gallery : existingProduct?.gallery,
    artworkVariant: existingProduct?.artworkVariant || 'navy-blazer',
    colors,
    sizes,
    description: item.description,
    specs: existingProduct?.specs?.length
      ? existingProduct.specs
      : [
          { label: 'منبع تامین', value: source.name },
          { label: 'کد مرجع تامین‌کننده', value: item.externalId },
        ],
    reviews: existingProduct?.reviews || [],
    keywords: existingProduct?.keywords?.length
      ? existingProduct.keywords
      : [item.name, CATEGORY_LABELS_MAP[item.category], source.name],
    variantStock,
    externalSourceId: source.id,
    externalProductId: item.externalId,
    externalRawPrice: item.rawPrice,
    manualPriceLocked: existingProduct?.manualPriceLocked ?? false,
  };
}
