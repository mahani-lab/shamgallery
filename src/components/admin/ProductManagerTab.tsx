import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckSquare,
  Download,
  Eye,
  EyeOff,
  History,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CategoryKey,
  CategoryRecord,
  Product,
  ProductColorKey,
  ProductColorOption,
  ProductFeatureFlags,
  ProductTypeKey,
} from '../../types/store';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import {
  resolveProductTaxAndFeePercent,
  syncProductPriceFromCost,
} from '../../utils/adminAnalytics';
import { TomanInput } from '../TomanInput';
import {
  PRODUCT_TYPE_PRESETS,
  formatToman,
  formatUploadedImageDimensionNotice,
  getProductTypePreset,
  getTotalProductStock,
  getVariantStock,
  isProductAvailable,
  makeVariantKey,
  toPersianDigits,
} from '../../utils/storeLogic';
import {
  deleteAdminMediaFile,
  ImagePixelDimensions,
  uploadAdminMediaFile,
} from '../../utils/mediaUpload';
import { ImageSlotPixelGuide } from './BuilderResponsivePanels';
import { ProductImage } from '../ProductMedia';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface ProductManagerTabProps {
  authToken?: string | null;
  products: Product[];
  categories?: CategoryRecord[];
  actorName?: string;
  onAddProduct: (product: Omit<Product, 'id' | 'slug' | 'rating' | 'reviewCount' | 'reviews'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onToggleProductStock: (productId: string) => void;
  onBulkUpdateProducts?: (updatedProducts: Product[], logMessage: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const COLOR_PRESETS: ProductColorOption[] = [
  { key: 'cream', label: 'کرم عاجی', hex: '#F3EBDD' },
  { key: 'gold-beige', label: 'شامپاینی', hex: '#D9BC91' },
  { key: 'sky-blue', label: 'آبی آسمانی', hex: '#7FA1C3' },
  { key: 'navy', label: 'سرمه‌ای تیره', hex: '#14294A' },
  { key: 'black', label: 'مشکی', hex: '#1B1E23' },
];

const STUDIO_IMAGES = [
  { label: 'کت آبی آسمانی', url: '/src/assets/images/prod_sky_blazer_1796324213300.jpg' },
  { label: 'شومیز ابریشم کرم', url: '/src/assets/images/prod_cream_silk_blouse_1796324213751.jpg' },
  { label: 'کیف دستی لوکس', url: '/src/assets/images/prod_luxury_handbag_1796324214458.jpg' },
  { label: 'کتانی مینیمال', url: '/src/assets/images/prod_minimal_sneakers_1796324214632.jpg' },
];

const CATEGORY_LABELS: Record<CategoryKey, string> = {
  women: 'زنانه',
  men: 'مردانه',
  'bags-shoes': 'کیف و کفش',
  accessories: 'اکسسوری',
};

export const ProductManagerTab: React.FC<ProductManagerTabProps> = ({
  authToken,
  products,
  categories = [],
  actorName = 'مدیر محصولات',
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onToggleProductStock,
  onBulkUpdateProducts,
  onNotify,
}) => {
  // Search, Filters & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryKey>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [publishFilter, setPublishFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'bestseller' | 'price-asc' | 'price-desc'>('newest');

  // Multi-select & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDiscountPercent, setBulkDiscountPercent] = useState('15');
  const [bulkCategory, setBulkCategory] = useState<CategoryKey>('women');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<CategoryKey>('women');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [productType, setProductType] = useState<ProductTypeKey>('apparel');
  const [featureFlags, setFeatureFlags] = useState<ProductFeatureFlags>({
    enableColors: true,
    enableSizes: true,
    enableSpecs: true,
    enableDimensions: true,
    enableDescription: true,
  });
  const [price, setPrice] = useState('');
  const [manualPriceLocked, setManualPriceLocked] = useState(false);
  const [originalPrice, setOriginalPrice] = useState('');
  const [discountPercent, setDiscountPercent] = useState('');
  const [buyCostPrice, setBuyCostPrice] = useState('');
  const [packagingCost, setPackagingCost] = useState('');
  const [prepMaterialsCost, setPrepMaterialsCost] = useState('');
  const [shippingAllocation, setShippingAllocation] = useState('');
  const [taxAndFeePercent, setTaxAndFeePercent] = useState('');
  const [targetProfitPercent, setTargetProfitPercent] = useState('');
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft' | 'out_of_stock'>('published');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [maxOrderQty, setMaxOrderQty] = useState('5');
  const [weightGrams, setWeightGrams] = useState('550');
  const [dimensionsCm, setDimensionsCm] = useState('35×28×6');
  const [videoUrl, setVideoUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [upsellIds, setUpsellIds] = useState<string[]>([]);
  const [image, setImage] = useState(STUDIO_IMAGES[0].url);
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [galleryInput, setGalleryInput] = useState('');
  const [colorOptions, setColorOptions] = useState<ProductColorOption[]>(
    COLOR_PRESETS.map((c) => ({ ...c, enabled: true }))
  );
  const [selectedColors, setSelectedColors] = useState<ProductColorKey[]>(['cream', 'navy']);
  const [newColorLabel, setNewColorLabel] = useState('');
  const [newColorHex, setNewColorHex] = useState('#B8860B');
  const [sizesText, setSizesText] = useState('S, M, L, XL');
  const [description, setDescription] = useState('');
  const [specRows, setSpecRows] = useState<Array<{ label: string; value: string; enabled: boolean }>>(
    () => getProductTypePreset('apparel').suggestedSpecs.map((s) => ({ ...s }))
  );
  const [inStock, setInStock] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isCurated, setIsCurated] = useState(true);
  const [variantStock, setVariantStock] = useState<Record<string, number>>({});
  const [bulkStockInput, setBulkStockInput] = useState('5');
  const [historyModalProduct, setHistoryModalProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const subCategories = useMemo(
    () => categories.filter((c) => c.parentId !== null),
    [categories]
  );

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>(Object.entries(CATEGORY_LABELS));
    for (const c of categories) {
      if (!c.parentId && c.slug) {
        map.set(c.slug, c.name || map.get(c.slug) || c.slug);
      }
    }
    return Array.from(map.entries()).map(([slug, label]) => ({
      slug: slug as CategoryKey,
      label,
    }));
  }, [categories]);

  const categoryLabelMap = useMemo(() => {
    const record: Record<string, string> = { ...CATEGORY_LABELS };
    for (const opt of categoryOptions) {
      record[opt.slug] = opt.label;
    }
    return record;
  }, [categoryOptions]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      const pub = p.publishStatus || 'published';
      if (publishFilter !== 'all' && pub !== publishFilter) return false;
      const totalStock = getTotalProductStock(p);
      const threshold = p.lowStockThreshold ?? 5;
      if (stockFilter === 'in_stock' && (!isProductAvailable(p) || totalStock === 0)) return false;
      if (stockFilter === 'out_of_stock' && (isProductAvailable(p) && totalStock > 0)) return false;
      if (stockFilter === 'low_stock' && (totalStock === 0 || totalStock > threshold)) return false;
      if (!q) return true;
      return `${p.name} ${p.id} ${p.sku || ''} ${(p.tags || []).join(' ')}`.toLowerCase().includes(q);
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    if (sortBy === 'bestseller') sorted.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    return sorted;
  }, [products, searchQuery, categoryFilter, stockFilter, publishFilter, sortBy]);

  const selectedColorObjects = useMemo(
    () => colorOptions.filter((c) => selectedColors.includes(c.key)),
    [colorOptions, selectedColors]
  );

  const parsedColors = useMemo(() => {
    if (featureFlags.enableColors === false) {
      return [{ key: 'default', label: 'استاندارد', hex: '#D9BC91', enabled: true }];
    }
    const active = selectedColorObjects.filter((c) => c.enabled !== false);
    if (active.length > 0) return active;
    if (selectedColorObjects.length > 0) return selectedColorObjects;
    return [colorOptions[0] || COLOR_PRESETS[0]];
  }, [colorOptions, selectedColorObjects, featureFlags.enableColors]);

  const parsedSizes = useMemo(() => {
    if (featureFlags.enableSizes === false) {
      return ['تک‌سایز'];
    }
    const arr = sizesText
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return arr.length > 0 ? arr : ['تک‌سایز'];
  }, [sizesText, featureFlags.enableSizes]);

  const getCellStock = (colorKey: string, size: string): number => {
    const key = makeVariantKey(colorKey, size);
    if (key in variantStock) {
      return Math.max(0, Math.floor(variantStock[key] || 0));
    }
    return 5;
  };

  const totalFormStock = useMemo(() => {
    let sum = 0;
    for (const c of parsedColors) {
      for (const s of parsedSizes) {
        sum += getCellStock(c.key, s);
      }
    }
    return sum;
  }, [parsedColors, parsedSizes, variantStock]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4500);
  };

  const applyProductTypePreset = (nextType: ProductTypeKey, replaceDetails: boolean) => {
    setProductType(nextType);
    const preset = getProductTypePreset(nextType);
    if (replaceDetails) {
      setSizesText(preset.defaultSizes);
      setDimensionsCm(preset.defaultDimensions);
      setWeightGrams(String(preset.defaultWeightGrams));
      setSpecRows(preset.suggestedSpecs.map((s) => ({ ...s })));
      setFeatureFlags((prev) => ({
        ...prev,
        enableColors: preset.enableColorsByDefault,
        enableSizes: preset.enableSizesByDefault,
      }));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSku('');
    setSubtitle('');
    setCategory('women');
    setSubcategoryId('');
    setProductType('apparel');
    setFeatureFlags({
      enableColors: true,
      enableSizes: true,
      enableSpecs: true,
      enableDimensions: true,
      enableDescription: true,
    });
    setPrice('');
    setManualPriceLocked(false);
    setOriginalPrice('');
    setDiscountPercent('');
    setBuyCostPrice('');
    setPackagingCost('');
    setPrepMaterialsCost('');
    setShippingAllocation('');
    setTaxAndFeePercent('');
    setTargetProfitPercent('');
    setPublishStatus('published');
    setLowStockThreshold('5');
    setMinOrderQty('1');
    setMaxOrderQty('5');
    setWeightGrams('550');
    setDimensionsCm('35×28×6');
    setVideoUrl('');
    setTagsText('');
    setSeoTitle('');
    setSeoDescription('');
    setRelatedIds([]);
    setUpsellIds([]);
    setImage(STUDIO_IMAGES[0].url);
    setGalleryUrls([]);
    setGalleryInput('');
    setColorOptions(COLOR_PRESETS.map((c) => ({ ...c, enabled: true })));
    setSelectedColors(['cream', 'navy']);
    setNewColorLabel('');
    setNewColorHex('#B8860B');
    setSizesText('S, M, L, XL');
    setDescription('');
    setSpecRows(getProductTypePreset('apparel').suggestedSpecs.map((s) => ({ ...s })));
    setInStock(true);
    setIsFeatured(false);
    setIsBestseller(false);
    setIsCurated(true);
    setVariantStock({});
    setBulkStockInput('5');
    setError(null);
  };

  const startEdit = (product: Product) => {
    setShowForm(true);
    setEditingId(product.id);
    setName(product.name);
    setSku(product.sku || '');
    setSubtitle(product.subtitle);
    setCategory(product.category);
    setSubcategoryId(product.subcategoryId || '');
    const inferredType: ProductTypeKey =
      product.productType ||
      (product.category === 'bags-shoes'
        ? 'bags-shoes'
        : product.category === 'accessories'
          ? 'accessories'
          : 'apparel');
    setProductType(inferredType);
    setFeatureFlags({
      enableColors: product.featureFlags?.enableColors ?? true,
      enableSizes: product.featureFlags?.enableSizes ?? true,
      enableSpecs: product.featureFlags?.enableSpecs ?? true,
      enableDimensions: product.featureFlags?.enableDimensions ?? true,
      enableDescription: product.featureFlags?.enableDescription ?? true,
    });
    setPrice(String(product.price));
    setManualPriceLocked(Boolean(product.manualPriceLocked));
    setOriginalPrice(product.originalPrice ? String(product.originalPrice) : '');
    setDiscountPercent(product.discountPercent ? String(product.discountPercent) : '');
    setBuyCostPrice(product.buyCostPrice !== undefined ? String(product.buyCostPrice) : '');
    setPackagingCost(product.packagingCost !== undefined ? String(product.packagingCost) : '');
    setPrepMaterialsCost(product.prepMaterialsCost !== undefined ? String(product.prepMaterialsCost) : '');
    setShippingAllocation(product.shippingAllocation !== undefined ? String(product.shippingAllocation) : '');
    const resolvedTaxPct = resolveProductTaxAndFeePercent(product);
    setTaxAndFeePercent(
      product.taxAndFeePercent !== undefined || resolvedTaxPct > 0 ? String(resolvedTaxPct) : ''
    );
    setTargetProfitPercent(product.targetProfitPercent !== undefined ? String(product.targetProfitPercent) : '');
    setPublishStatus(product.publishStatus || 'published');
    setLowStockThreshold(String(product.lowStockThreshold ?? 5));
    setMinOrderQty(String(product.minOrderQty ?? 1));
    setMaxOrderQty(String(product.maxOrderQty ?? 5));
    setWeightGrams(String(product.weightGrams ?? 550));
    setDimensionsCm(product.dimensionsCm || '');
    setVideoUrl(product.videoUrl || '');
    setTagsText((product.tags || []).join('، '));
    setSeoTitle(product.seoTitle || '');
    setSeoDescription(product.seoDescription || '');
    setRelatedIds(product.relatedProductIds || []);
    setUpsellIds(product.upsellProductIds || []);
    setImage(product.image || STUDIO_IMAGES[0].url);
    setGalleryUrls((product.gallery || []).filter((g) => g && g !== product.image));
    setGalleryInput('');

    const productColors = product.colors || [];
    const productSizes = product.sizes || [];
    const mergedColorsMap = new Map<string, ProductColorOption>();
    COLOR_PRESETS.forEach((c) => mergedColorsMap.set(c.key, { ...c, enabled: true }));
    productColors.forEach((c) => {
      if (c.key && c.key !== 'default') {
        mergedColorsMap.set(c.key, { ...c, enabled: c.enabled !== false });
      }
    });
    setColorOptions(Array.from(mergedColorsMap.values()));
    setSelectedColors(productColors.map((c) => c.key));
    setNewColorLabel('');
    setNewColorHex('#B8860B');
    setSizesText(productSizes.join(', '));
    setDescription(product.description);
    setSpecRows(
      (product.specs || []).map((s) => ({
        label: s.label,
        value: s.value,
        enabled: s.enabled !== false,
      }))
    );
    setInStock(isProductAvailable(product));
    setIsFeatured(Boolean(product.isFeatured));
    setIsBestseller(Boolean(product.isBestseller));
    setIsCurated(Boolean(product.isCurated));

    const matrix: Record<string, number> = {};
    for (const c of productColors) {
      for (const s of productSizes) {
        matrix[makeVariantKey(c.key, s)] = getVariantStock(product, c.key, s);
      }
    }
    setVariantStock(matrix);
    setError(null);
  };

  const toggleColor = (key: ProductColorKey) => {
    setSelectedColors((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  const toggleColorEnabled = (key: ProductColorKey) => {
    setColorOptions((prev) =>
      prev.map((c) => (c.key === key ? { ...c, enabled: c.enabled === false } : c))
    );
  };

  const handleAddCustomColor = () => {
    const label = newColorLabel.trim();
    if (!label) return;
    const key = `custom-${label.replace(/\s+/g, '-').slice(0, 18)}-${Date.now().toString(36).slice(-4)}`;
    const nextColor: ProductColorOption = {
      key,
      label,
      hex: newColorHex || '#B8860B',
      enabled: true,
    };
    setColorOptions((prev) => [...prev, nextColor]);
    setSelectedColors((prev) => [...prev, key]);
    setNewColorLabel('');
  };

  const handleSetCellStock = (colorKey: string, size: string, rawVal: string) => {
    const val = Math.max(0, Math.floor(Number(rawVal) || 0));
    const cellKey = makeVariantKey(colorKey, size);
    setVariantStock((prev) => ({ ...prev, [cellKey]: val }));
  };

  const handleApplyBulkVariantStock = () => {
    const val = Math.max(0, Math.floor(Number(bulkStockInput) || 0));
    const next: Record<string, number> = {};
    for (const c of parsedColors) {
      for (const s of parsedSizes) {
        next[makeVariantKey(c.key, s)] = val;
      }
    }
    setVariantStock(next);
    setInStock(val > 0);
  };

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadedProductDims, setUploadedProductDims] = useState<ImagePixelDimensions | null>(null);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>, addToGallery = false) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await uploadAdminMediaFile(file, authToken, { addToLibrary: true });
      if (!res.ok || !res.url) {
        const msg = res.error || 'آپلود تصویر محصول ناموفق بود.';
        setError(msg);
        onNotify?.(msg, 'error');
        return;
      }
      if (res.dimensions) {
        setUploadedProductDims(res.dimensions);
      }
      if (addToGallery) {
        setGalleryUrls((prev) => [...prev, res.url!]);
      } else {
        setImage(res.url);
      }
      const okMsg = res.dimensions
        ? formatUploadedImageDimensionNotice('product-main', res.dimensions)
        : 'تصویر با موفقیت آپلود و ذخیره شد.';
      notify(okMsg);
      onNotify?.(okMsg, 'success');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDeleteMainImage = async () => {
    const prev = image;
    setImage('');
    if (prev) {
      await deleteAdminMediaFile(prev, authToken);
    }
    notify('تصویر اصلی محصول حذف شد.');
  };

  const costBreakdownPreview = useMemo(() => {
    const baseBuy = Math.max(0, Number(buyCostPrice) || 0);
    const profitPct = Math.max(0, Number(targetProfitPercent) || 0);
    const taxPct = Math.max(0, Number(taxAndFeePercent) || 0);
    const taxAmount = Math.round((baseBuy * taxPct) / 100);
    const unitProfitAmount = Math.round((baseBuy * profitPct) / 100);
    const finalPayable = baseBuy + taxAmount + unitProfitAmount;
    const operationalExtras =
      Math.max(0, Number(packagingCost) || 0) +
      Math.max(0, Number(prepMaterialsCost) || 0) +
      Math.max(0, Number(shippingAllocation) || 0);
    const totalCost = finalPayable + operationalExtras;
    return {
      taxPct,
      profitPct,
      taxAmount,
      unitProfitAmount,
      finalPayable,
      totalCost,
    };
  }, [
    buyCostPrice,
    targetProfitPercent,
    taxAndFeePercent,
    packagingCost,
    prepMaterialsCost,
    shippingAllocation,
  ]);

  const effectiveSellingPrice =
    !manualPriceLocked && costBreakdownPreview.totalCost > 0
      ? costBreakdownPreview.totalCost
      : Math.max(0, Number(price) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = effectiveSellingPrice;
    if (!name.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('لطفاً نام محصول و قیمت معتبر (به تومان) را وارد کنید.');
      return;
    }

    const specs = specRows
      .filter((row) => row.label.trim() || row.value.trim())
      .map((row) => ({
        label: row.label.trim() || 'مشخصه',
        value: row.value.trim() || 'ممتاز',
        enabled: row.enabled,
      }));

    const colorsToSave =
      featureFlags.enableColors === false
        ? [{ key: 'default', label: 'استاندارد', hex: '#D9BC91', enabled: true }]
        : selectedColorObjects.length > 0
          ? selectedColorObjects
          : parsedColors;

    const finalMatrix: Record<string, number> = {};
    let totalCount = 0;
    for (const c of parsedColors) {
      for (const s of parsedSizes) {
        const qty = getCellStock(c.key, s);
        finalMatrix[makeVariantKey(c.key, s)] = qty;
        totalCount += qty;
      }
    }

    const computedInStock = totalCount > 0 ? inStock : false;
    const combinedGallery = [image.trim() || STUDIO_IMAGES[0].url, ...galleryUrls.filter(Boolean)];
    const parsedTags = tagsText
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const commonPayload = {
      sku: sku.trim() || `SHM-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      subtitle: subtitle.trim() || 'طراحی اختصاصی شَـم گالری',
      category,
      subcategoryId: subcategoryId || undefined,
      productType,
      featureFlags,
      categoryLabel: categoryLabelMap[category] || category,
      price: numericPrice,
      manualPriceLocked,
      originalPrice: originalPrice ? Number(originalPrice) : undefined,
      discountPercent: discountPercent ? Number(discountPercent) : undefined,
      buyCostPrice: buyCostPrice !== '' ? Math.max(0, Number(buyCostPrice) || 0) : undefined,
      packagingCost: packagingCost !== '' ? Math.max(0, Number(packagingCost) || 0) : undefined,
      prepMaterialsCost:
        prepMaterialsCost !== '' ? Math.max(0, Number(prepMaterialsCost) || 0) : undefined,
      shippingAllocation:
        shippingAllocation !== '' ? Math.max(0, Number(shippingAllocation) || 0) : undefined,
      taxAndFeePercent:
        taxAndFeePercent !== '' ? Math.max(0, Number(taxAndFeePercent) || 0) : undefined,
      taxAndFeeCost: undefined,
      targetProfitPercent:
        targetProfitPercent !== '' ? Math.max(0, Number(targetProfitPercent) || 0) : undefined,
      publishStatus: computedInStock ? publishStatus : 'out_of_stock',
      lowStockThreshold: Math.max(1, Number(lowStockThreshold) || 5),
      minOrderQty: Math.max(1, Number(minOrderQty) || 1),
      maxOrderQty: Math.max(1, Number(maxOrderQty) || 5),
      weightGrams: Number(weightGrams) || 500,
      dimensionsCm: dimensionsCm.trim() || undefined,
      videoUrl: videoUrl.trim() || undefined,
      tags: parsedTags,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      relatedProductIds: relatedIds,
      upsellProductIds: upsellIds,
      inStock: computedInStock,
      isFeatured,
      isBestseller,
      isCurated,
      image: image.trim() || STUDIO_IMAGES[0].url,
      gallery: combinedGallery,
      colors: colorsToSave,
      sizes: parsedSizes,
      variantStock: finalMatrix,
      description:
        description.trim() ||
        'محصول منتخب مزون شَـم گالری با پارچه ممتاز، دوخت ظریف و بسته‌بندی اختصاصی.',
      specs: specs.length > 0 ? specs : [{ label: 'کیفیت ساخت', value: 'استاندارد مزونی', enabled: true }],
      keywords: [
        name.trim(),
        categoryLabelMap[category] || category,
        getProductTypePreset(productType).label,
        sku.trim(),
        ...parsedTags,
      ].filter(Boolean),
    };

    if (editingId) {
      const existing = products.find((p) => p.id === editingId);
      if (existing) {
        const nextHistory = [
          {
            id: `ph-${Date.now()}`,
            date: 'هم‌اکنون',
            actor: actorName,
            changeSummary:
              existing.price !== numericPrice
                ? `تغییر قیمت از ${formatToman(existing.price)} به ${formatToman(numericPrice)} · موجودی ${toPersianDigits(totalCount)}`
                : `به‌روزرسانی مشخصات و موجودی (${toPersianDigits(totalCount)} عدد)`,
            oldPrice: existing.price,
            newPrice: numericPrice,
            totalStock: totalCount,
          },
          ...(existing.history || []),
        ].slice(0, 20);
        const syncedUpdated = syncProductPriceFromCost({
          ...existing,
          ...commonPayload,
          history: nextHistory,
        });
        onUpdateProduct(syncedUpdated);
        notify(`محصول «${name.trim()}» به‌روزرسانی شد.`);
      }
    } else {
      const syncedCreated = syncProductPriceFromCost({
        ...commonPayload,
        id: 'temp',
        slug: 'temp',
        rating: 5,
        reviewCount: 0,
        reviews: [],
      });
      onAddProduct({ ...commonPayload, price: syncedCreated.price });
      notify(`محصول جدید «${name.trim()}» منتشر شد.`);
    }

    resetForm();
    setShowForm(false);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const applyBulkAction = (action: 'publish' | 'draft' | 'discount' | 'category' | 'delete') => {
    if (selectedIds.length === 0) return;
    if (action === 'delete') {
      if (onBulkUpdateProducts) {
        onBulkUpdateProducts(
          products.filter((p) => !selectedIds.includes(p.id)),
          `حذف گروهی ${toPersianDigits(selectedIds.length)} محصول`
        );
      } else {
        selectedIds.forEach((id) => onDeleteProduct(id));
      }
      setSelectedIds([]);
      notify('محصولات انتخاب‌شده حذف شدند.');
      return;
    }

    const updatedList = products.map((p) => {
      if (!selectedIds.includes(p.id)) return p;
      if (action === 'publish') return { ...p, publishStatus: 'published' as const };
      if (action === 'draft') return { ...p, publishStatus: 'draft' as const };
      if (action === 'category') {
        return {
          ...p,
          category: bulkCategory,
          categoryLabel: categoryLabelMap[bulkCategory] || bulkCategory,
        };
      }
      if (action === 'discount') {
        const pct = Math.min(80, Math.max(1, Number(bulkDiscountPercent) || 10));
        const base = p.originalPrice || p.price;
        const discounted = Math.round((base * (100 - pct)) / 100);
        return { ...p, originalPrice: base, price: discounted, discountPercent: pct };
      }
      return p;
    });

    if (onBulkUpdateProducts) {
      onBulkUpdateProducts(updatedList, `ویرایش گروهی ${toPersianDigits(selectedIds.length)} محصول`);
    } else {
      updatedList.filter((p) => selectedIds.includes(p.id)).forEach((p) => onUpdateProduct(p));
    }
    setSelectedIds([]);
    notify('تغییرات گروهی روی محصولات انتخاب‌شده اعمال شد.');
  };

  const handleExportProductsExcel = () => {
    const headers = [
      'شناسه',
      'کد کالا (SKU)',
      'نام محصول',
      'دسته‌بندی',
      'قیمت (تومان)',
      'موجودی کل',
      'وضعیت انتشار',
    ];
    const rows = filteredProducts.map((p) => [
      p.id,
      p.sku || '—',
      p.name,
      p.categoryLabel,
      p.price,
      getTotalProductStock(p),
      p.publishStatus === 'draft'
        ? 'پیش‌نویس'
        : p.publishStatus === 'out_of_stock'
          ? 'ناموجود'
          : 'منتشرشده',
    ]);
    downloadStyledRtlExcel(
      'sham-products-catalog.xls',
      [
        {
          name: 'کاتالوگ محصولات',
          headers,
          rows,
          summaryRows: [
            [
              'جمع کل',
              `${toPersianDigits(rows.length)} کالا`,
              '',
              '',
              '',
              rows.reduce((s, r) => s + Number(r[5] || 0), 0),
              '',
            ],
          ],
        },
      ],
      'کاتالوگ محصولات شَـم گالری'
    );
    notify('فایل اکسل راست‌به‌چپ محصولات دانلود شد.');
  };

  const handleImportProductsCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      let added = 0;
      for (const line of lines.slice(1)) {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const [pName, pSku, pPriceRaw, pCategoryRaw] = cols;
        const pPrice = Number(pPriceRaw);
        if (pName && Number.isFinite(pPrice) && pPrice > 0) {
          const matchedCat = categoryOptions.find(
            (opt) => opt.slug === pCategoryRaw || opt.label === pCategoryRaw
          );
          const cat: CategoryKey = matchedCat ? matchedCat.slug : 'women';
          const catLabel = categoryLabelMap[cat] || cat;
          const importedColors = COLOR_PRESETS.slice(0, 2);
          const importedSizes = ['S', 'M', 'L'];
          const importedMatrix: Record<string, number> = {};
          for (const col of importedColors) {
            for (const sz of importedSizes) {
              importedMatrix[makeVariantKey(col.key, sz)] = 5;
            }
          }
          onAddProduct({
            sku: pSku || `IMP-${Date.now().toString().slice(-4)}-${added}`,
            name: pName,
            subtitle: 'ورود گروهی از فایل CSV',
            category: cat,
            categoryLabel: catLabel,
            price: pPrice,
            inStock: true,
            isCurated: true,
            publishStatus: 'published',
            image: STUDIO_IMAGES[0].url,
            gallery: [STUDIO_IMAGES[0].url],
            colors: importedColors,
            sizes: importedSizes,
            variantStock: importedMatrix,
            description: `${pName} — واردشده از فایل اکسل کاتالوگ.`,
            specs: [{ label: 'وضعیت', value: 'واردشده از CSV' }],
            keywords: [pName, catLabel],
          });
          added += 1;
        }
      }
      notify(
        added > 0
          ? `${toPersianDigits(added)} محصول جدید از فایل CSV اضافه شد.`
          : 'ردیف معتبری در فایل CSV یافت نشد (فرمت: نام، کد کالا، قیمت، دسته).'
      );
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Search, Filters, CSV Import/Export, Add Button */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              <AdminEditableText
                contentKey="admin.tab.products.title"
                fallback="مدیریت کامل محصولات و انبار"
              />{' '}
              ({toPersianDigits(products.length)} کالا)
            </h2>
            <p className="text-xs text-slate-500">
              جست‌وجوی پیشرفته، فیلتر موجودی، ویرایش گروهی، ماتریس رنگ و سایز و درون‌ریزی CSV
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                {feedback}
              </span>
            )}
            <button
              type="button"
              onClick={handleExportProductsExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی اکسل (Excel)</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>ورود CSV</span>
              <input type="file" accept=".csv" onChange={handleImportProductsCsv} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>{showForm && !editingId ? 'بستن فرم' : 'افزودن محصول جدید'}</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جست‌وجو با نام، شناسه یا کد محصول (SKU)..."
              className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | CategoryKey)}
            aria-label="فیلتر دسته‌بندی محصول"
            className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
          >
            <option value="all">همه دسته‌ها</option>
            {categoryOptions.map((opt) => (
              <option key={opt.slug} value={opt.slug}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
            aria-label="فیلتر وضعیت موجودی"
            className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
          >
            <option value="all">همه وضعیت‌های موجودی</option>
            <option value="in_stock">موجود در انبار</option>
            <option value="low_stock">کم‌موجود (هشدار)</option>
            <option value="out_of_stock">ناموجود</option>
          </select>
          <div className="flex gap-2">
            <select
              value={publishFilter}
              onChange={(e) => setPublishFilter(e.target.value as typeof publishFilter)}
              aria-label="فیلتر وضعیت انتشار"
              className="flex-1 px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
            >
              <option value="all">انتشار: همه</option>
              <option value="published">منتشرشده</option>
              <option value="draft">پیش‌نویس</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="مرتب‌سازی محصولات"
              className="flex-1 px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
            >
              <option value="newest">جدیدترین</option>
              <option value="bestseller">پرفروش‌ترین</option>
              <option value="price-asc">ارزان‌ترین</option>
              <option value="price-desc">گران‌ترین</option>
            </select>
          </div>
        </div>

        {/* Multi-Select Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="p-3 rounded-xl bg-[#0A1830] text-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold">
              {toPersianDigits(selectedIds.length)} محصول انتخاب شده:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => applyBulkAction('publish')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
              >
                انتشار گروهی
              </button>
              <button
                type="button"
                onClick={() => applyBulkAction('draft')}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 text-white font-bold cursor-pointer"
              >
                انتقال به پیش‌نویس
              </button>
              <div className="flex items-center gap-1 bg-white/10 px-2 py-1 rounded-lg">
                <input
                  type="number"
                  dir="ltr"
                  value={bulkDiscountPercent}
                  onChange={(e) => setBulkDiscountPercent(e.target.value)}
                  className="w-12 px-1 py-0.5 rounded bg-white text-slate-900 text-center"
                />
                <button
                  type="button"
                  onClick={() => applyBulkAction('discount')}
                  className="font-bold text-[#F5DFB5] cursor-pointer"
                >
                  ٪ تخفیف گروهی
                </button>
              </div>
              <div className="flex items-center gap-1 bg-white/10 px-2 py-1 rounded-lg">
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value as CategoryKey)}
                  className="bg-white text-slate-900 rounded px-1.5 py-0.5"
                >
                  {categoryOptions.map((opt) => (
                    <option key={opt.slug} value={opt.slug}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => applyBulkAction('category')}
                  className="font-bold text-[#F5DFB5] cursor-pointer"
                >
                  تغییر دسته
                </button>
              </div>
              <button
                type="button"
                onClick={() => applyBulkAction('delete')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                حذف گروهی
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Full Product Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">
              {editingId ? 'ویرایش کامل محصول' : 'افزودن محصول جدید'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="text-slate-500 hover:text-slate-900 font-bold cursor-pointer"
            >
              بستن فرم
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام محصول *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: مانتو ابریشم مهتاب"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">کد کالا (SKU)</label>
              <input
                type="text"
                dir="ltr"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SHM-WM-109"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">زیرعنوان کوتاه</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="تن‌خور مزونی با دوخت اختصاصی"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">دسته‌بندی اصلی</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryKey)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {categoryOptions.map((opt) => (
                  <option key={opt.slug} value={opt.slug}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">زیردسته</label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              >
                <option value="">بدون زیردسته</option>
                {subCategories.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">وضعیت انتشار</label>
              <select
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as typeof publishStatus)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="published">منتشرشده (فعال در فروشگاه)</option>
                <option value="draft">پیش‌نویس (مخفی در فروشگاه)</option>
                <option value="out_of_stock">ناموجود</option>
              </select>
            </div>

            {/* Product Type Preset & Global Feature Enable/Disable Toggles */}
            <div className="md:col-span-3 p-4 rounded-xl bg-[#0A1830]/[0.03] border border-[#A87D47]/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold text-slate-900">
                    نوع محصول مد و پوشاک و تنظیم ویژگی‌های قابل نمایش
                  </p>
                  <p className="text-[11px] text-slate-500">
                    هر بخش (رنگ، سایز، ویژگی‌ها، ابعاد یا توضیحات) را می‌توانید فعال یا غیرفعال کنید تا در صفحه محصول نمایش داده شود یا پنهان بماند.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    applyProductTypePreset(productType, true);
                    notify(`الگوی ویژگی‌های «${getProductTypePreset(productType).label}» بارگذاری شد.`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold text-[11px] cursor-pointer"
                >
                  بارگذاری ویژگی‌های پیشنهادی این نوع
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(PRODUCT_TYPE_PRESETS) as ProductTypeKey[]).map((typeKey) => {
                  const preset = PRODUCT_TYPE_PRESETS[typeKey];
                  const active = productType === typeKey;
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => applyProductTypePreset(typeKey, !editingId)}
                      className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0A1830] text-white border-[#0A1830]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#A87D47]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {[
                  { key: 'enableColors' as const, label: 'انتخاب رنگ' },
                  { key: 'enableSizes' as const, label: 'انتخاب سایز' },
                  { key: 'enableSpecs' as const, label: 'جدول ویژگی‌ها' },
                  { key: 'enableDimensions' as const, label: 'وزن و ابعاد' },
                  { key: 'enableDescription' as const, label: 'توضیحات محصول' },
                ].map((item) => {
                  const isOn = featureFlags[item.key] !== false;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setFeatureFlags((prev) => ({ ...prev, [item.key]: !isOn }))
                      }
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        isOn
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="inline-flex items-center gap-1">
                        {isOn ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{isOn ? 'فعال' : 'غیرفعال'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <label className="block font-bold text-slate-700">
                  قیمت فروش (تومان) *
                  {costBreakdownPreview.totalCost > 0 && !manualPriceLocked && (
                    <span className="mr-1.5 text-[10px] font-bold text-emerald-700">
                      (خودکار — قابل ویرایش دستی)
                    </span>
                  )}
                  {manualPriceLocked && (
                    <span className="mr-1.5 text-[10px] font-bold text-amber-700">
                      (مقدار دستی فعال)
                    </span>
                  )}
                </label>
                {costBreakdownPreview.totalCost > 0 && manualPriceLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualPriceLocked(false);
                      setPrice(String(costBreakdownPreview.totalCost));
                    }}
                    className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    بازگشت به خودکار ({formatToman(costBreakdownPreview.totalCost)})
                  </button>
                )}
              </div>
              <TomanInput
                aria-label="قیمت فروش محصول"
                value={effectiveSellingPrice}
                onChangeValue={(num) => {
                  setManualPriceLocked(true);
                  setPrice(num > 0 ? String(num) : '');
                }}
                className={`py-2 rounded-xl border border-slate-200 ${
                  manualPriceLocked
                    ? 'bg-amber-50/50 text-slate-900 font-extrabold border-amber-300'
                    : costBreakdownPreview.totalCost > 0
                      ? 'bg-emerald-50/60 text-emerald-900 font-extrabold'
                      : 'bg-slate-50'
                }`}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">قیمت قبل تخفیف</label>
              <TomanInput
                value={Number(originalPrice) || 0}
                onChangeValue={(num) => setOriginalPrice(num > 0 ? String(num) : '')}
                className="py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">درصد تخفیف</label>
              <input
                type="number"
                dir="ltr"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>

            <div className="md:col-span-3 space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">قیمت خرید / تولید (تومان)</label>
                  <TomanInput
                    value={Number(buyCostPrice) || 0}
                    onChangeValue={(num) => setBuyCostPrice(num > 0 ? String(num) : '')}
                    allowZeroPlaceholder="1,500,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">درصد سود محصول (٪)</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step="0.5"
                    dir="ltr"
                    value={targetProfitPercent}
                    onChange={(e) => setTargetProfitPercent(e.target.value)}
                    placeholder="25"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-left tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">هزینه بسته‌بندی هر عدد</label>
                  <TomanInput
                    value={Number(packagingCost) || 0}
                    onChangeValue={(num) => setPackagingCost(num > 0 ? String(num) : '')}
                    allowZeroPlaceholder="60,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">وسایل آماده‌سازی محصول</label>
                  <TomanInput
                    value={Number(prepMaterialsCost) || 0}
                    onChangeValue={(num) => setPrepMaterialsCost(num > 0 ? String(num) : '')}
                    allowZeroPlaceholder="40,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">سهم ارسال / لجستیک</label>
                  <TomanInput
                    value={Number(shippingAllocation) || 0}
                    onChangeValue={(num) => setShippingAllocation(num > 0 ? String(num) : '')}
                    allowZeroPlaceholder="50,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مالیات و کارمزد (٪)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    dir="ltr"
                    value={taxAndFeePercent}
                    onChange={(e) => setTaxAndFeePercent(e.target.value)}
                    placeholder="9"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-left tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">
                    مبلغ مالیات و کارمزد ({toPersianDigits(costBreakdownPreview.taxPct)}٪):
                  </span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatToman(costBreakdownPreview.taxAmount)}
                  </strong>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">
                    سود هر واحد (حاشیه {toPersianDigits(costBreakdownPreview.profitPct)}٪):
                  </span>
                  <strong className="text-emerald-700 tabular-nums">
                    {formatToman(costBreakdownPreview.unitProfitAmount)}
                  </strong>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">نهایی خرید برای پرداخت:</span>
                  <strong className="text-[#0A1830] tabular-nums">
                    {formatToman(costBreakdownPreview.finalPayable)}
                  </strong>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                  <span className="text-emerald-800 block font-bold">
                    قیمت تمام‌شده کل (قیمت فروش سایت):
                  </span>
                  <strong className="text-emerald-950 tabular-nums">
                    {formatToman(costBreakdownPreview.totalCost)}
                  </strong>
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">هشدار کم‌بودن موجودی</label>
              <input
                type="number"
                dir="ltr"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">حداقل سفارش</label>
                <input
                  type="number"
                  dir="ltr"
                  value={minOrderQty}
                  onChange={(e) => setMinOrderQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">حداکثر سفارش</label>
                <input
                  type="number"
                  dir="ltr"
                  value={maxOrderQty}
                  onChange={(e) => setMaxOrderQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">وزن (گرم)</label>
                <input
                  type="number"
                  dir="ltr"
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ابعاد (سانتی‌متر)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={dimensionsCm}
                  onChange={(e) => setDimensionsCm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
              </div>
            </div>
          </div>

          {/* Media: Image, Gallery & Video */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <p className="font-extrabold text-slate-900">تصاویر گالری و ویدیوی معرفی محصول</p>
            <ImageSlotPixelGuide slotKey="product-main" uploadedDims={uploadedProductDims} />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">آدرس تصویر اصلی یا انتخاب آماده</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-white border border-slate-200 text-left"
                  />
                  <label className="px-3 py-2 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      onChange={(e) => void handleUploadImage(e, false)}
                      className="hidden"
                    />
                  </label>
                  {image && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteMainImage()}
                      className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {STUDIO_IMAGES.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => setImage(img.url)}
                      className="px-2 py-1 rounded bg-white border border-slate-200 hover:border-[#0A1830] cursor-pointer"
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">لینک ویدیو معرفی محصول (اختیاری)</label>
                <input
                  type="url"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://example.com/product-video.mp4"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-left"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={galleryInput}
                    onChange={(e) => setGalleryInput(e.target.value)}
                    placeholder="افزودن لینک تصویر گالری..."
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (galleryInput.trim()) {
                        setGalleryUrls((p) => [...p, galleryInput.trim()]);
                        setGalleryInput('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 font-bold cursor-pointer"
                  >
                    + گالری
                  </button>
                  <label className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" />
                    <span>آپلود گالری</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      onChange={(e) => void handleUploadImage(e, true)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
            {galleryUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {galleryUrls.map((g, idx) => (
                  <div key={idx} className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-300">
                    <img src={g} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        void deleteAdminMediaFile(g, authToken);
                        setGalleryUrls((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label="حذف تصویر گالری"
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Colors, Sizes & Variant Stock Matrix */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#A87D47]" />
                  <span>تنوع رنگ، سایز و موجودی دقیق هر ترکیب (کل: {toPersianDigits(totalFormStock)})</span>
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setFeatureFlags((prev) => ({
                      ...prev,
                      enableColors: prev.enableColors === false,
                    }))
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                    featureFlags.enableColors !== false
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-200 border-slate-300 text-slate-600'
                  }`}
                >
                  رنگ: {featureFlags.enableColors !== false ? 'فعال' : 'غیرفعال'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFeatureFlags((prev) => ({
                      ...prev,
                      enableSizes: prev.enableSizes === false,
                    }))
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                    featureFlags.enableSizes !== false
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-200 border-slate-300 text-slate-600'
                  }`}
                >
                  سایز: {featureFlags.enableSizes !== false ? 'فعال' : 'غیرفعال'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  dir="ltr"
                  value={bulkStockInput}
                  onChange={(e) => setBulkStockInput(e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg bg-white border border-slate-200 text-center"
                />
                <button
                  type="button"
                  onClick={handleApplyBulkVariantStock}
                  className="px-3 py-1 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                >
                  اعمال به همه خانه‌ها
                </button>
              </div>
            </div>

            {featureFlags.enableColors !== false && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {colorOptions.map((c) => {
                    const selected = selectedColors.includes(c.key);
                    const isColorActive = c.enabled !== false;
                    return (
                      <div
                        key={c.key}
                        className={`inline-flex items-center gap-1 rounded-lg border p-1 ${
                          selected
                            ? isColorActive
                              ? 'bg-[#0A1830] text-white border-[#0A1830]'
                              : 'bg-slate-200 text-slate-600 border-slate-300'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleColor(c.key)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer font-bold"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-slate-300"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span className={!isColorActive ? 'line-through opacity-70' : ''}>{c.label}</span>
                        </button>
                        {selected && (
                          <button
                            type="button"
                            onClick={() => toggleColorEnabled(c.key)}
                            title={isColorActive ? 'غیرفعال کردن نمایش این رنگ' : 'فعال کردن نمایش این رنگ'}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              isColorActive
                                ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                : 'bg-slate-600 text-white'
                            }`}
                          >
                            {isColorActive ? 'فعال' : 'غیرفعال'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newColorLabel}
                    onChange={(e) => setNewColorLabel(e.target.value)}
                    placeholder="نام رنگ دلخواه (مثال: طلایی رزگلد / نقره‌ای)..."
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-white border border-slate-200"
                  />
                  <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer">
                    <span className="text-[11px] font-bold text-slate-600">کد رنگ:</span>
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddCustomColor}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#A87D47] hover:bg-[#936a38] text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن رنگ دلخواه</span>
                  </button>
                </div>
              </div>
            )}

            {featureFlags.enableSizes !== false && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-bold text-slate-700">سایزها / اندازه‌ها (جدا با کاما):</label>
                <input
                  type="text"
                  dir="ltr"
                  value={sizesText}
                  onChange={(e) => setSizesText(e.target.value)}
                  placeholder="S, M, L, XL یا 38mm, 42mm"
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2">رنگ / سایز</th>
                    {parsedSizes.map((s) => (
                      <th key={s} className="py-2 px-2 text-center" dir="ltr">
                        {s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsedColors.map((c) => (
                    <tr key={c.key} className="border-b border-slate-100">
                      <td className="py-1.5 px-2 font-bold">{c.label}</td>
                      {parsedSizes.map((s) => (
                        <td key={s} className="py-1.5 px-1 text-center">
                          <input
                            type="number"
                            min={0}
                            dir="ltr"
                            value={getCellStock(c.key, s)}
                            onChange={(e) => handleSetCellStock(c.key, s, e.target.value)}
                            className="w-16 px-2 py-1 rounded-lg bg-white border border-slate-300 text-center font-bold tabular-nums"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Description, Structured Specs Builder with Enable/Disable per row, Tags, SEO */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">توضیحات کامل محصول</label>
                <button
                  type="button"
                  onClick={() =>
                    setFeatureFlags((prev) => ({
                      ...prev,
                      enableDescription: prev.enableDescription === false,
                    }))
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                    featureFlags.enableDescription !== false
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-200 border-slate-300 text-slate-600'
                  }`}
                >
                  {featureFlags.enableDescription !== false ? 'فعال در صفحه محصول' : 'غیرفعال'}
                </button>
              </div>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={featureFlags.enableDescription === false}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 disabled:opacity-50"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700">
                  ویژگی‌ها و مشخصات محصول ({getProductTypePreset(productType).label})
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFeatureFlags((prev) => ({
                        ...prev,
                        enableSpecs: prev.enableSpecs === false,
                      }))
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                      featureFlags.enableSpecs !== false
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-200 border-slate-300 text-slate-600'
                    }`}
                  >
                    {featureFlags.enableSpecs !== false ? 'بخش فعال' : 'بخش غیرفعال'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSpecRows((prev) => [...prev, { label: '', value: '', enabled: true }])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#0A1830] text-white font-bold text-[10px] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>افزودن ویژگی</span>
                  </button>
                </div>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pl-1">
                {specRows.map((row, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${
                      row.enabled ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/70 border-slate-200 opacity-65'
                    }`}
                  >
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) =>
                        setSpecRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                        )
                      }
                      placeholder="عنوان ویژگی (مثال: نوع موتور)"
                      className="w-1/3 px-2 py-1.5 rounded bg-white border border-slate-200 font-bold"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) =>
                        setSpecRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                        )
                      }
                      placeholder="مقدار ویژگی..."
                      className="flex-1 px-2 py-1.5 rounded bg-white border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSpecRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r))
                        )
                      }
                      className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer shrink-0 ${
                        row.enabled
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-200 border-slate-300 text-slate-600'
                      }`}
                    >
                      {row.enabled ? 'فعال' : 'غیرفعال'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecRows((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="حذف ردیف ویژگی"
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">برچسب‌ها (جدا با کاما)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="جدید، پاییزه، ابریشمی، مجلسی"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">عنوان سئو (Meta Title)</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">توضیحات سئو محصول (Meta Description)</label>
              <input
                type="text"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          </div>

          {/* Complementary & Upsell Product Pickers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-800">
                  محصولات مکمل و ست پیشنهادی (صفحه محصول)
                </p>
                <span className="text-[11px] font-bold text-[#A87D47] tabular-nums">
                  {toPersianDigits(relatedIds.length)} انتخاب
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                در بخش «ست پیشنهادی و محصولات مکمل» صفحه همین محصول نمایش داده می‌شوند.
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                {products
                  .filter((p) => p.id !== editingId)
                  .map((candidate) => {
                    const checked = relatedIds.includes(candidate.id);
                    return (
                      <label
                        key={`rel-${candidate.id}`}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                          checked
                            ? 'bg-[#0A1830]/5 border-[#0A1830]/40 text-slate-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setRelatedIds((prev) =>
                                prev.includes(candidate.id)
                                  ? prev.filter((id) => id !== candidate.id)
                                  : [...prev, candidate.id]
                              )
                            }
                            className="accent-[#0A1830]"
                          />
                          <span className="truncate">{candidate.name}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                          {candidate.categoryLabel}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-800">
                  پیشنهادهای تکمیل سبد خرید (Cross-sell / Upsell)
                </p>
                <span className="text-[11px] font-bold text-[#A87D47] tabular-nums">
                  {toPersianDigits(upsellIds.length)} انتخاب
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                وقتی مشتری این محصول را به سبد اضافه کند، این موارد در سبد خرید پیشنهاد می‌شوند.
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                {products
                  .filter((p) => p.id !== editingId)
                  .map((candidate) => {
                    const checked = upsellIds.includes(candidate.id);
                    return (
                      <label
                        key={`upsell-${candidate.id}`}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                          checked
                            ? 'bg-[#A87D47]/10 border-[#A87D47]/50 text-slate-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setUpsellIds((prev) =>
                                prev.includes(candidate.id)
                                  ? prev.filter((id) => id !== candidate.id)
                                  : [...prev, candidate.id]
                              )
                            }
                            className="accent-[#A87D47]"
                          />
                          <span className="truncate">{candidate.name}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                          {formatToman(candidate.price)}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsFeatured((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                isFeatured
                  ? 'bg-[#A87D47] text-white border-[#A87D47]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>محصول ویژه {isFeatured ? '✓ (فعال)' : '(غیرفعال)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsBestseller((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                isBestseller
                  ? 'bg-[#0A1830] text-white border-[#0A1830]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>نشان پرفروش {isBestseller ? '✓ (فعال)' : '(غیرفعال)'}</span>
            </button>
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
              <input type="checkbox" checked={isCurated} onChange={(e) => setIsCurated(e.target.checked)} />
              <span>نمایش در کالکشن منتخب صفحه خانه</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white font-bold cursor-pointer"
            >
              {editingId ? 'ذخیره تغییرات محصول' : 'ثبت و انتشار محصول'}
            </button>
          </div>
        </form>
      )}

      {/* Products List Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() =>
              setSelectedIds(
                selectedIds.length === filteredProducts.length
                  ? []
                  : filteredProducts.map((p) => p.id)
              )
            }
            className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer"
          >
            {selectedIds.length === filteredProducts.length && filteredProducts.length > 0 ? (
              <CheckSquare className="w-4 h-4 text-[#0A1830]" />
            ) : (
              <Square className="w-4 h-4" />
            )}
            <span>انتخاب همه ({toPersianDigits(filteredProducts.length)})</span>
          </button>
          <span>نمایش بر اساس فیلتر انتخاب‌شده</span>
        </div>

        <div className="space-y-2.5">
          {filteredProducts.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-8">
              محصولی مطابق فیلتر انتخاب‌شده یافت نشد.
            </p>
          )}
          {filteredProducts.map((product) => {
            const totalStock = getTotalProductStock(product);
            const available = isProductAvailable(product);
            const selected = selectedIds.includes(product.id);
            const lowThreshold = product.lowStockThreshold ?? 5;
            return (
              <div
                key={product.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleSelect(product.id)}
                    aria-label={`انتخاب ${product.name}`}
                    className="text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                  >
                    {selected ? (
                      <CheckSquare className="w-4 h-4 text-[#0A1830]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  <div className="w-12 h-14 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0">
                    <ProductImage product={product} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-extrabold text-xs text-slate-900 truncate">{product.name}</p>
                      <span className="text-[10px] font-mono text-slate-500" dir="ltr">
                        {product.sku || product.id}
                      </span>
                      {product.productType && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                          {getProductTypePreset(product.productType).label}
                        </span>
                      )}
                      {product.publishStatus === 'draft' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                          پیش‌نویس
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      {product.categoryLabel} · {formatToman(product.price)} · موجودی:{' '}
                      <strong
                        className={
                          !available || totalStock === 0
                            ? 'text-rose-700'
                            : totalStock <= lowThreshold
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {toPersianDigits(totalStock)} عدد
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const nextFeatured = !product.isFeatured;
                      onUpdateProduct({ ...product, isFeatured: nextFeatured });
                      notify(
                        nextFeatured
                          ? `نشان «محصول ویژه» برای «${product.name}» فعال شد.`
                          : `نشان «محصول ویژه» از «${product.name}» برداشته شد.`
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      product.isFeatured
                        ? 'bg-[#A87D47] text-white border-[#A87D47]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#A87D47]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>محصول ویژه</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextBest = !product.isBestseller;
                      onUpdateProduct({ ...product, isBestseller: nextBest });
                      notify(
                        nextBest
                          ? `نشان «پرفروش» برای «${product.name}» فعال شد.`
                          : `نشان «پرفروش» از «${product.name}» برداشته شد.`
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      product.isBestseller
                        ? 'bg-[#0A1830] text-white border-[#0A1830]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#0A1830]'
                    }`}
                  >
                    <Award className="w-3 h-3" />
                    <span>پرفروش</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryModalProduct(product)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>تاریخچه</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleProductStock(product.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      available
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {available ? 'موجود' : 'ناموجود'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(product)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>ویرایش</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProduct(product.id)}
                    aria-label={`حذف ${product.name}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Price & Stock History Modal */}
      {historyModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h4 className="text-sm font-extrabold text-slate-900">
                تاریخچه تغییرات قیمت و موجودی: {historyModalProduct.name}
              </h4>
              <button
                type="button"
                onClick={() => setHistoryModalProduct(null)}
                className="text-xs font-bold text-slate-500 cursor-pointer"
              >
                بستن
              </button>
            </div>
            {!historyModalProduct.history || historyModalProduct.history.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">هنوز تغییری برای این محصول ثبت نشده است.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {historyModalProduct.history.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>{h.actor}</span>
                      <span className="text-slate-400">{h.date}</span>
                    </div>
                    <p className="text-slate-600">{h.changeSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
