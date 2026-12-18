export type PageId =
  | 'home'
  | 'shop'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'account'
  | 'wishlist'
  | 'about'
  | 'contact'
  | 'blog'
  | 'cms';

export type CategoryKey = 'women' | 'men' | 'bags-shoes' | 'accessories' | (string & {});

export type ProductColorKey = 'cream' | 'gold-beige' | 'sky-blue' | 'navy' | 'black' | (string & {});

export type ProductTypeKey =
  | 'apparel'
  | 'watch'
  | 'hat'
  | 'jewelry'
  | 'bags-shoes'
  | 'accessories'
  | 'custom';

export interface ProductFeatureFlags {
  enableColors?: boolean;
  enableSizes?: boolean;
  enableSpecs?: boolean;
  enableDimensions?: boolean;
  enableDescription?: boolean;
  enableVideo?: boolean;
}

export type SortOption = 'newest' | 'price-asc' | 'price-desc' | 'popular' | 'bestseller';

export interface ProductColorOption {
  key: ProductColorKey;
  label: string;
  hex: string;
  enabled?: boolean;
}

export interface ProductReview {
  id: string;
  productId?: string;
  productName?: string;
  author: string;
  date: string;
  rating: number;
  comment: string;
  status?: 'pending' | 'approved' | 'rejected' | 'spam';
  adminReply?: string;
  isReadByAdmin?: boolean;
}

export type GarmentArtworkVariant =
  | 'sweater'
  | 'trench'
  | 'navy-blazer'
  | 'black-bag'
  | 'linen-shirt'
  | 'striped-knit';

export interface ProductHistoryEntry {
  id: string;
  date: string;
  actor: string;
  changeSummary: string;
  oldPrice?: number;
  newPrice?: number;
  totalStock?: number;
}

export interface Product {
  id: string;
  sku?: string;
  slug: string;
  name: string;
  subtitle: string;
  category: CategoryKey;
  subcategoryId?: string;
  categoryLabel: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rating: number;
  reviewCount: number;
  salesCount?: number;
  viewCount?: number;
  inStock: boolean;
  publishStatus?: 'published' | 'draft' | 'out_of_stock';
  lowStockThreshold?: number;
  minOrderQty?: number;
  maxOrderQty?: number;
  weightGrams?: number;
  dimensionsCm?: string;
  isFeatured?: boolean;
  isBestseller?: boolean;
  isCurated?: boolean;
  image?: string;
  imageAlt?: string;
  gallery?: string[];
  videoUrl?: string;
  artworkVariant?: GarmentArtworkVariant;
  colors: ProductColorOption[];
  sizes: string[];
  productType?: ProductTypeKey;
  featureFlags?: ProductFeatureFlags;
  description: string;
  specs: { label: string; value: string; enabled?: boolean }[];
  reviews: ProductReview[];
  keywords: string[];
  tags?: string[];
  relatedProductIds?: string[];
  upsellProductIds?: string[];
  seoTitle?: string;
  seoDescription?: string;
  variantStock?: Record<string, number>;
  history?: ProductHistoryEntry[];
  externalSourceId?: string;
  externalProductId?: string;
  externalRawPrice?: number;
  manualPriceLocked?: boolean;
  buyCostPrice?: number;
  packagingCost?: number;
  prepMaterialsCost?: number;
  shippingAllocation?: number;
  taxAndFeePercent?: number;
  taxAndFeeCost?: number;
  targetProfitPercent?: number;
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  parentId: string | null;
  order: number;
  active: boolean;
  seoTitle: string;
  seoDescription: string;
}

export interface CartItem {
  productId: string;
  colorKey: ProductColorKey;
  colorLabel: string;
  size: string;
  quantity: number;
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'preparing'
  | 'ready_to_ship'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export interface OrderNotificationLog {
  id: string;
  channel: 'sms' | 'email';
  recipient: string;
  message: string;
  sentAt: string;
}

export interface OrderRecord {
  id: string;
  trackingCode: string;
  postalTrackingCode?: string;
  shippingCarrier?: string;
  shippingMethodId?: string;
  shippingMethodName?: string;
  shippingCost?: number;
  discountAmount?: number;
  couponCode?: string;
  giftCardCode?: string;
  receiptAccessToken?: string;
  date: string;
  createdAtIso?: string;
  status: OrderStatus;
  statusLabel: string;
  paymentStatus?: 'pending' | 'paid' | 'failed' | 'refunded';
  transactionRef?: string;
  gatewayId?: string;
  gatewayAuthority?: string;
  gatewayRefId?: string;
  cardReceiptImageUrl?: string;
  cardReceiptText?: string;
  cardReviewStatus?: 'pending_verification' | 'verified' | 'rejected';
  cardReviewNote?: string;
  cardVerifiedAt?: string;
  cardVerifiedBy?: string;
  loyaltyPointsAwarded?: number;
  dropshipSyncLog?: string[];
  total: number;
  buyerUserId?: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  internalNotes?: string;
  cancelReason?: string;
  returnReason?: string;
  refundAmount?: number;
  notificationLogs?: OrderNotificationLog[];
  items: Array<{
    productId: string;
    name: string;
    colorLabel: string;
    size: string;
    quantity: number;
    price: number;
    image?: string;
    artworkVariant?: GarmentArtworkVariant;
  }>;
  shippingAddress: string;
  paymentMethod: string;
}

export interface UserAddress {
  id: string;
  userId?: string;
  title: string;
  recipient: string;
  phone: string;
  province: string;
  city: string;
  fullAddress: string;
  isDefault: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  walletBalance: number;
  discountCodesCount: number;
  loyaltyPoints?: number;
}

export interface CheckoutFormState {
  fullName: string;
  phone: string;
  province: string;
  city: string;
  fullAddress: string;
  billingSameAsShipping: boolean;
  paymentMethod: 'online' | 'cod' | 'shetab' | 'card_to_card';
  shippingMethodId?: string;
  giftCardCode?: string;
  cardReceiptImageUrl?: string;
  cardReceiptText?: string;
}

export interface ShopFilterState {
  searchQuery: string;
  category: CategoryKey | 'all';
  color: ProductColorKey | 'all';
  maxPrice: number;
  inStockOnly: boolean;
  sortBy: SortOption;
}

export type EditableContentMap = Record<string, string>;

export type AdminRole =
  | 'super-admin'
  | 'sales-manager'
  | 'product-manager'
  | 'content-manager'
  | 'accountant'
  | 'support-agent'
  | 'vip-customer';

export type AdminPermission =
  | 'manage_dashboard'
  | 'manage_products'
  | 'manage_categories'
  | 'manage_orders'
  | 'manage_customers'
  | 'manage_discounts'
  | 'manage_reports'
  | 'manage_analytics'
  | 'manage_finance'
  | 'manage_gateways'
  | 'manage_shipping'
  | 'edit_elementor'
  | 'manage_pages'
  | 'manage_menus'
  | 'manage_relations'
  | 'manage_plugins_seo'
  | 'manage_users'
  | 'manage_security';

export type LoginMethod = 'email' | 'phone';

export type CustomerSegment = 'new' | 'loyal' | 'vip' | 'inactive';

export interface ManagedUser {
  id: string;
  username: string;
  password?: string;
  passwordHash?: string;
  fullName: string;
  email: string;
  phone: string;
  role: AdminRole;
  permissions: AdminPermission[];
  status: 'active' | 'suspended';
  blockReason?: string;
  customerSegment?: CustomerSegment;
  internalNote?: string;
  loyaltyPoints?: number;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface DiscountCoupon {
  id: string;
  code: string;
  campaignName: string;
  type: 'percent' | 'fixed';
  value: number;
  scope: 'all' | 'category' | 'products';
  targetCategory?: CategoryKey;
  targetProductIds?: string[];
  startDate: string;
  endDate: string;
  minOrderAmount: number;
  maxTotalUses: number;
  usedCount: number;
  totalDiscountGiven: number;
  perUserLimit: number;
  assignedCustomerEmail?: string;
  firstOrderOnly: boolean;
  active: boolean;
  sentToSegment?: CustomerSegment | 'all';
}

export interface LoyaltyRewardTier {
  id: string;
  pointsRequired: number;
  label: string;
  description: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderAmount: number;
  active?: boolean;
}

export interface GiftCard {
  id: string;
  code: string;
  balance: number;
  initialBalance: number;
  assignedEmail?: string;
  expiresAt: string;
  active: boolean;
}

export interface PaymentGatewayConfig {
  id: string;
  name: string;
  subtitle: string;
  providerCode: string;
  gatewayType?: 'online' | 'cod' | 'card_to_card';
  merchantId: string;
  callbackUrl: string;
  cardNumber?: string;
  cardHolder?: string;
  bankName?: string;
  transferInstructions?: string;
  enabled: boolean;
  sandboxMode: boolean;
  feePercent: number;
  minAmount: number;
}

export type ExpenseCategory =
  | 'purchase_cogs'
  | 'packaging'
  | 'prep_supplies'
  | 'shipping'
  | 'marketing'
  | 'operations'
  | 'tax_fees'
  | 'other';

export interface StoreExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
  quantity?: number;
  unitCost?: number;
  linkedProductId?: string;
  isRecurring?: boolean;
  transactionType?: 'expense' | 'purchase' | 'refund_loss';
}

export interface ShippingMethod {
  id: string;
  name: string;
  carrier: string;
  pricingType: 'flat' | 'weight_based' | 'free_over_threshold' | 'pickup';
  baseCost: number;
  perKgCost?: number;
  freeThreshold?: number;
  zones: string[];
  estimatedDays: string;
  apiEndpoint?: string;
  enabled: boolean;
}

export interface SeoRedirect {
  id: string;
  fromPath: string;
  toPath: string;
  code: 301 | 302;
  hits: number;
}

export interface SeoSettings {
  siteTitle: string;
  metaDescription: string;
  focusKeywords: string;
  canonicalDomain: string;
  enableSchemaJsonLd: boolean;
  enableSitemap: boolean;
  ogTitle: string;
  robotsTxt?: string;
  searchConsoleCode?: string;
  redirects?: SeoRedirect[];
}

export type BlockPlacement = 'header-top' | 'hero-after' | 'story-after' | 'footer-before';
export type BlockStyleVariant = 'promo-banner' | 'announcement-bar' | 'text-card' | 'cta-box';

export type BuilderWidgetType =
  | 'heading'
  | 'text'
  | 'image'
  | 'slider'
  | 'video'
  | 'products-grid'
  | 'button-banner'
  | 'feature-list'
  | 'social-icons'
  | 'accordion-faq';

export type DeviceViewportKey = 'desktop' | 'tablet' | 'mobile';

export type ImageSlotGuideKey =
  | 'hero-slide'
  | 'story'
  | 'about'
  | 'subpage-banner'
  | 'startup-ad'
  | 'scheduled-banner'
  | 'custom-block'
  | 'canvas-widget'
  | 'category-card'
  | 'product-main'
  | 'blog-cover'
  | 'enamad-logo'
  | 'admin-login-logo';

export interface MediaFrameSpec {
  imageUrl?: string;
  widthPx?: number;
  widthPct?: number;
  heightPx?: number;
  maxHeightPx?: number;
  objectFit?: 'cover' | 'contain' | 'fill';
  objectPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right';
  borderRadiusPx?: number;
  scalePct?: number;
}

export interface ResponsiveMediaFrame {
  autoFit?: boolean;
  desktop?: MediaFrameSpec;
  tablet?: MediaFrameSpec;
  mobile?: MediaFrameSpec;
}

export type CinematicAnimationPreset =
  | 'none'
  | 'cinematic-fade'
  | 'curtain-unveil'
  | 'gold-shimmer'
  | 'kinetic-slide'
  | 'float-parallax';

export interface ViewportGeometryOverride {
  widthPx?: number;
  minHeightPx?: number;
  paddingX?: number;
  paddingY?: number;
  offsetX?: number;
  offsetY?: number;
  fontSizePx?: number;
  borderRadiusPx?: number;
  scalePct?: number;
  textAlign?: 'right' | 'center' | 'left';
  hideOnViewport?: boolean;
  bgColor?: string;
  textColor?: string;
}

export interface BuilderWidget {
  id: string;
  type: BuilderWidgetType;
  badgeText?: string;
  title: string;
  body: string;
  buttonText?: string;
  buttonPage?: PageId;
  buttonCategory?: CategoryKey | 'all';
  buttonUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaFrame?: ResponsiveMediaFrame;
  items?: Array<{ title: string; subtitle: string }>;
  styles: {
    bgColor: string;
    textColor: string;
    accentColor: string;
    paddingPx: number;
    borderRadiusPx: number;
    fontSizePx: number;
    textAlign: 'right' | 'center' | 'left';
    hideOnMobile?: boolean;
    hideOnDesktop?: boolean;
    widthPx?: number;
    widthPct?: number;
    minHeightPx?: number;
    offsetX?: number;
    offsetY?: number;
    buttonWidthPx?: number;
    buttonHeightPx?: number;
    buttonFontSizePx?: number;
    buttonRadiusPx?: number;
    buttonOffsetX?: number;
    buttonOffsetY?: number;
  };
}

export interface VisualBuilderSection {
  id: string;
  name: string;
  placement: BlockPlacement;
  columns: 1 | 2 | 3;
  visible: boolean;
  bgColor: string;
  paddingY: number;
  targetPages?: PageId[];
  widgets: BuilderWidget[];
}

export interface BuilderRevision {
  id: string;
  savedAt: string;
  author: string;
  note: string;
  published: boolean;
  sections: VisualBuilderSection[];
}

export interface HeroSlideConfig {
  id: string;
  image: string;
  alt: string;
  hasOverlayCopy: boolean;
  showOverlay?: boolean;
  mobileImageFit?: 'cover' | 'contain';
  mediaFrame?: ResponsiveMediaFrame;
  titleKey?: string;
  subtitleKey?: string;
  ctaKey?: string;
  customTitle?: string;
  customSubtitle?: string;
  customCtaText?: string;
  targetPage: PageId;
  targetCategory?: CategoryKey | 'all';
  targetUrl?: string;
}

export interface SectionStyleOverride {
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
  paddingY?: number;
  paddingX?: number;
  borderRadiusPx?: number;
  fontSizePx?: number;
  textAlign?: 'right' | 'center' | 'left';
  widthPx?: number;
  minHeightPx?: number;
  offsetX?: number;
  offsetY?: number;
  scalePct?: number;
  hideOnViewport?: boolean;
  tablet?: ViewportGeometryOverride;
  mobile?: ViewportGeometryOverride;
}

export interface SectionLinkOverride {
  targetPage: PageId;
  targetCategory?: CategoryKey | 'all';
  targetSlug?: string;
  customUrl?: string;
}

export interface StartupAdConfig {
  enabled: boolean;
  badgeText?: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  ctaText?: string;
  targetPage?: PageId;
  targetCategory?: CategoryKey | 'all';
  targetUrl?: string;
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
  fontFamily?: string;
  animationStyle?: CinematicAnimationPreset;
  backdropStyle?: 'cinematic-dark' | 'frosted-gold' | 'editorial-split';
  delayMs?: number;
  frequency?: 'every-visit' | 'once-per-session' | 'once-per-day';
  autoCloseSeconds?: number;
  showCloseButton?: boolean;
  mediaFrame?: ResponsiveMediaFrame;
}

export interface CustomElementorBlock {
  id: string;
  badgeText?: string;
  title: string;
  body: string;
  buttonText: string;
  buttonPage: PageId;
  buttonCategory?: CategoryKey | 'all';
  buttonUrl?: string;
  placement: BlockPlacement;
  targetPages?: PageId[];
  variant: BlockStyleVariant;
  layoutFormat?: 'split' | 'centered' | 'card' | 'minimal';
  bgColor: string;
  textColor: string;
  accentColor: string;
  paddingPx?: number;
  borderRadiusPx?: number;
  fontSizePx?: number;
  textAlign?: 'right' | 'center' | 'left';
  imageUrl?: string;
  mediaFrame?: ResponsiveMediaFrame;
  widthPx?: number;
  minHeightPx?: number;
  offsetX?: number;
  offsetY?: number;
  buttonWidthPx?: number;
  buttonHeightPx?: number;
  buttonFontSizePx?: number;
  buttonRadiusPx?: number;
  buttonOffsetX?: number;
  buttonOffsetY?: number;
  buttonAlign?: 'right' | 'center' | 'left';
  animationStyle?: CinematicAnimationPreset;
  visible: boolean;
}

export interface SiteAppearanceConfig {
  heroImage: string;
  storyImage: string;
  aboutImage?: string;
  sectionImages?: Record<string, string>;
  mediaFrames?: Record<string, ResponsiveMediaFrame>;
  heroSlides?: HeroSlideConfig[];
  sectionStyles?: Record<string, SectionStyleOverride>;
  sectionLinks?: Record<string, SectionLinkOverride>;
  hiddenElements?: Record<string, boolean>;
  elementStyles?: Record<string, SectionStyleOverride>;
  startupAd?: StartupAdConfig;
  showHeroSection: boolean;
  showCategoriesSection: boolean;
  showStorySection: boolean;
  showTrustSection: boolean;
  showCuratedSection: boolean;
  showNewsletterSection: boolean;
  headerBgColor: string;
  footerBgColor: string;
  pageBgColor: string;
  primaryGoldColor: string;
  fontFamily?: 'Vazirmatn' | 'Cormorant Garamond';
  baseFontSizePx?: number;
  borderRadiusScale: 'sharp' | 'rounded' | 'pill';
  headerStyle?: 'centered-royal' | 'modern-row' | 'minimal';
  footerStyle?: '4-column' | 'compact';
  liveEditEnabled?: boolean;
  showEnamadBadge?: boolean;
  enamadImageUrl?: string;
  enamadLinkUrl?: string;
  adminLoginCardBgColor?: string;
  adminLoginButtonBgColor?: string;
  adminLoginAuthDefaultMethod?: 'otp' | 'password';
  adminLoginShowBackLink?: boolean;
  adminLoginLogoUrl?: string;
  adminPanelSidebarBgColor?: string;
  adminPanelHeaderBgColor?: string;
  adminPanelBgColor?: string;
  adminPanelAccentColor?: string;
  customerAuthCardBgColor?: string;
  customerAuthHeaderBgColor?: string;
  customerAuthButtonBgColor?: string;
  customerAuthDefaultMethod?: 'otp' | 'password';
  customerAuthDefaultTab?: 'login' | 'register';
  customBlocks: CustomElementorBlock[];
  visualSectionsDraft?: VisualBuilderSection[];
  visualSectionsPublished?: VisualBuilderSection[];
  savedTemplates?: VisualBuilderSection[];
  builderRevisions?: BuilderRevision[];
  scheduledPublishAt?: string;
  zarinpalSealEnabled?: boolean;
  supportWidgetConfig?: {
    enabled: boolean;
    title: string;
    welcomeText: string;
    whatsappPhone?: string;
    telegramHandle?: string;
    instagramHandle?: string;
    phone?: string;
    supportPhone?: string;
    position?: 'left' | 'right';
  };
}

export interface CmsPage {
  id: string;
  slug: string;
  title: string;
  pageType: 'legal' | 'faq' | 'shipping-guide' | 'campaign' | 'custom';
  body: string;
  seoTitle: string;
  seoDescription: string;
  status: 'published' | 'draft';
  updatedAt: string;
}

export type BlogBlockType =
  | 'paragraph'
  | 'heading'
  | 'image'
  | 'gallery'
  | 'video'
  | 'link'
  | 'table'
  | 'quote'
  | 'list'
  | 'columns'
  | 'divider'
  | 'button'
  | 'products'
  | 'collection'
  | 'banner'
  | 'size-guide';

export type BlogColumnChildType = 'paragraph' | 'heading' | 'image' | 'button';

export interface BlogColumnItem {
  id: string;
  type: BlogColumnChildType;
  text: string;
  headingLevel?: 2 | 3;
  imageUrl?: string;
  alt?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  align?: 'start' | 'center' | 'end';
}

export interface BlogColumnCell {
  id: string;
  items: BlogColumnItem[];
}

export interface BlogBlockBase {
  id: string;
  type: BlogBlockType;
  align?: 'right' | 'center' | 'left';
  dir?: 'rtl' | 'ltr' | 'auto';
}

export interface BlogParagraphBlock extends BlogBlockBase {
  type: 'paragraph';
  text: string;
  bold?: boolean;
  italic?: boolean;
  dropCap?: boolean;
  linkUrl?: string;
}

export interface BlogHeadingBlock extends BlogBlockBase {
  type: 'heading';
  level: 1 | 2 | 3;
  text: string;
}

export interface BlogImageBlock extends BlogBlockBase {
  type: 'image';
  url: string;
  thumbnailUrl?: string;
  alt: string;
  caption?: string;
  widthPx?: number;
  heightPx?: number;
  objectFit?: 'cover' | 'contain' | 'fill';
  borderRadiusPx?: number;
}

export interface BlogGalleryItem {
  id: string;
  url: string;
  thumbnailUrl?: string;
  alt: string;
  caption?: string;
}

export interface BlogGalleryBlock extends BlogBlockBase {
  type: 'gallery';
  columns: 2 | 3 | 4;
  caption?: string;
  items: BlogGalleryItem[];
}

export interface BlogVideoBlock extends BlogBlockBase {
  type: 'video';
  url: string;
  posterUrl?: string;
  caption?: string;
  aspectRatio?: '16:9' | '4:3' | '9:16';
}

export interface BlogLinkBlock extends BlogBlockBase {
  type: 'link';
  title: string;
  url: string;
  description?: string;
  buttonLabel?: string;
}

export interface BlogTableBlock extends BlogBlockBase {
  type: 'table';
  caption?: string;
  hasHeader: boolean;
  headers: string[];
  rows: string[][];
}

export interface BlogQuoteBlock extends BlogBlockBase {
  type: 'quote';
  text: string;
  citation?: string;
  variant?: 'editorial' | 'gold-border';
}

export interface BlogListBlock extends BlogBlockBase {
  type: 'list';
  ordered: boolean;
  items: string[];
}

export interface BlogColumnsBlock extends BlogBlockBase {
  type: 'columns';
  columnCount: 2 | 3;
  columns: BlogColumnCell[];
}

export interface BlogDividerBlock extends BlogBlockBase {
  type: 'divider';
  variant: 'gold-line' | 'dots' | 'subtle';
}

export interface BlogButtonBlock extends BlogBlockBase {
  type: 'button';
  label: string;
  url?: string;
  targetPage?: PageId;
  productId?: string;
  variant: 'primary' | 'secondary' | 'gold';
}

export interface BlogProductsBlock extends BlogBlockBase {
  type: 'products';
  title?: string;
  productIds: string[];
  layout: 'grid' | 'row';
}

export interface BlogCollectionBlock extends BlogBlockBase {
  type: 'collection';
  title: string;
  subtitle?: string;
  categorySlug: CategoryKey | string;
  ctaLabel?: string;
  coverImage?: string;
}

export interface BlogBannerBlock extends BlogBlockBase {
  type: 'banner';
  badge?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  targetPage?: PageId;
  bgColor: string;
  textColor: string;
  imageUrl?: string;
}

export interface BlogSizeGuideBlock extends BlogBlockBase {
  type: 'size-guide';
  title: string;
  note?: string;
  headers: string[];
  rows: string[][];
}

export type BlogBlock =
  | BlogParagraphBlock
  | BlogHeadingBlock
  | BlogImageBlock
  | BlogGalleryBlock
  | BlogVideoBlock
  | BlogLinkBlock
  | BlogTableBlock
  | BlogQuoteBlock
  | BlogListBlock
  | BlogColumnsBlock
  | BlogDividerBlock
  | BlogButtonBlock
  | BlogProductsBlock
  | BlogCollectionBlock
  | BlogBannerBlock
  | BlogSizeGuideBlock;

export interface BlogRevision {
  id: string;
  savedAt: string;
  savedAtIso: string;
  author: string;
  note?: string;
  title: string;
  excerpt: string;
  content: string;
  status: 'published' | 'draft' | 'scheduled';
  blocks?: BlogBlock[];
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  blocks?: BlogBlock[];
  category: string;
  tags: string[];
  author: string;
  coverImage: string;
  coverThumbnailUrl?: string;
  coverAlt?: string;
  ogImage?: string;
  mediaFrame?: ResponsiveMediaFrame;
  publishedAt: string;
  scheduledAt?: string;
  createdAtIso?: string;
  updatedAt?: string;
  autoSavedAt?: string;
  status: 'published' | 'draft' | 'scheduled';
  locale?: 'fa' | 'en';
  dir?: 'rtl' | 'ltr';
  featured?: boolean;
  readingTimeMinutes?: number;
  seoTitle?: string;
  seoDescription?: string;
  relatedProductIds?: string[];
  revisions?: BlogRevision[];
}

export type RmaRequestType = 'return' | 'exchange';

export type RmaRequestStatus =
  | 'pending_review'
  | 'approved_awaiting_return'
  | 'received_inspecting'
  | 'completed'
  | 'rejected';

export interface RmaTimelineEntry {
  id: string;
  status: RmaRequestStatus;
  label: string;
  note?: string;
  actor: string;
  time: string;
}

export interface RmaRequest {
  id: string;
  orderId: string;
  orderTrackingCode: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  requestType: RmaRequestType;
  productId: string;
  productName: string;
  currentColorLabel?: string;
  currentSize: string;
  quantity: number;
  unitPrice: number;
  desiredSize?: string;
  desiredColorLabel?: string;
  reason: string;
  customerNote?: string;
  imageUrl?: string;
  status: RmaRequestStatus;
  statusLabel: string;
  adminNote?: string;
  refundAmount?: number;
  stockRestored?: boolean;
  createdAt: string;
  createdAtIso?: string;
  updatedAt: string;
  timeline: RmaTimelineEntry[];
}

export interface MenuItemNode {
  id: string;
  label: string;
  targetPage: PageId;
  targetCategory?: CategoryKey | 'all';
  targetSlug?: string;
  children?: Array<{
    id: string;
    label: string;
    targetPage: PageId;
    targetCategory?: CategoryKey | 'all';
    targetSlug?: string;
  }>;
}

export interface MenuGroup {
  id: string;
  name: string;
  location: 'header' | 'footer-links' | 'footer-services' | 'mobile';
  items: MenuItemNode[];
}

export interface ContactMessage {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewing' | 'answered' | 'closed';
  assignedAdminId?: string;
  adminReply?: string;
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  segment: 'general' | 'vip' | 'campaign';
  status: 'subscribed' | 'unsubscribed';
  subscribedAt: string;
}

export type TicketSubject =
  | 'پیگیری سفارش و ارسال'
  | 'تعویض یا مرجوعی کالا'
  | 'مشکل پرداخت و درگاه'
  | 'مشاوره سایز و استایل'
  | 'سایر موارد';

export interface SupportTicket {
  id: string;
  userId?: string;
  subject: TicketSubject;
  orderTrackingCode?: string;
  status: 'open' | 'in_progress' | 'answered' | 'closed';
  statusLabel: string;
  assignedAdminId?: string;
  createdAt: string;
  createdAtIso?: string;
  updatedAt: string;
  archivedAt?: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  messages: Array<{
    id: string;
    sender: 'user' | 'support';
    senderName: string;
    text: string;
    time: string;
  }>;
}

export interface Ga4Config {
  enabled: boolean;
  measurementId: string;
  propertyId: string;
  hasApiSecretConfigured?: boolean;
  lastSyncedAt?: string;
}

export interface AnalyticsEvent {
  id: string;
  type: 'page_view' | 'product_view' | 'add_to_cart' | 'begin_checkout' | 'purchase';
  path: string;
  productId?: string;
  source: 'google' | 'social' | 'ads' | 'direct';
  sessionId: string;
  timestamp: string;
  value?: number;
}

export interface SecurityLogEntry {
  id: string;
  actor: string;
  action: string;
  category: 'auth' | 'product' | 'order' | 'finance' | 'builder' | 'security' | 'system';
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export interface ActiveSessionRecord {
  id: string;
  userId: string;
  userName: string;
  role: AdminRole;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface SecuritySettings {
  twoFactorRequiredForAdmins: boolean;
  maxFailedLoginAttempts: number;
  lockoutMinutes: number;
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
  lastAutoBackupAt?: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  type: 'image' | 'video' | 'file';
  uploadedAt: string;
}

export interface AbandonedCartRecord {
  id: string;
  customerEmail: string;
  customerName: string;
  itemsCount: number;
  totalValue: number;
  updatedAt: string;
  notified?: boolean;
}

export interface ScheduledBanner {
  id: string;
  title: string;
  subtitle: string;
  placement: BlockPlacement;
  startsAt: string;
  endsAt: string;
  targetPage: PageId;
  active: boolean;
  bgColor?: string;
  textColor?: string;
  fontFamily?: string;
  animationStyle?: CinematicAnimationPreset;
  isDynamicMarquee?: boolean;
  ctaText?: string;
  imageUrl?: string;
  backdropStyle?: 'glass' | 'noir-gold' | 'pearl-silk' | 'editorial';
  mediaFrame?: ResponsiveMediaFrame;
}

export interface AdminNotification {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export type ExternalApiPreset = 'custom' | 'woocommerce' | 'shopify' | 'dummyjson' | 'fakestore';
export type ExternalApiAuthType = 'none' | 'bearer' | 'api-key' | 'basic';

export interface ExternalApiFieldMap {
  itemsPath: string;
  idPath: string;
  namePath: string;
  subtitlePath?: string;
  descriptionPath?: string;
  pricePath: string;
  originalPricePath?: string;
  imagePath: string;
  galleryPath?: string;
  categoryPath?: string;
  stockPath?: string;
  skuPath?: string;
}

export interface ExternalApiPricingRule {
  currencyMultiplier: number;
  markupPercent: number;
  fixedMarkup: number;
  discountPercent: number;
  roundToNearest: 0 | 1000 | 10000 | 50000 | 100000;
}

export interface ExternalApiSource {
  id: string;
  name: string;
  preset: ExternalApiPreset;
  endpointUrl: string;
  method: 'GET' | 'POST';
  authType: ExternalApiAuthType;
  authHeaderName?: string;
  hasSecretConfigured?: boolean;
  active: boolean;
  defaultCategory: CategoryKey;
  defaultPublishStatus: 'published' | 'draft';
  fieldMap: ExternalApiFieldMap;
  pricingRule: ExternalApiPricingRule;
  orderWebhookUrl?: string;
  autoForwardOrders?: boolean;
  lastSyncedAt?: string;
  lastStatus?: 'ok' | 'error' | 'never';
  lastError?: string;
  importedCount?: number;
}

export interface ExternalMappedProductPreview {
  externalId: string;
  sku: string;
  name: string;
  subtitle: string;
  description: string;
  rawPrice: number;
  rawOriginalPrice?: number;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  image: string;
  gallery: string[];
  category: CategoryKey;
  categoryLabel: string;
  stockCount: number;
  publishStatus: 'published' | 'draft';
  selected: boolean;
  alreadyImported?: boolean;
}

export type SmsProvider =
  | 'none'
  | 'kavenegar'
  | 'melipayamak'
  | 'farazsms'
  | 'ghasedak'
  | 'custom-webhook';

export interface SmsSettings {
  enabled: boolean;
  provider: SmsProvider;
  senderNumber: string;
  otpPatternCode?: string;
  customWebhookUrl?: string;
  otpExpirySeconds: number;
  hasApiKeyConfigured?: boolean;
  lastTestedAt?: string;
}

export interface StoreDatabase {
  products: Product[];
  categories: CategoryRecord[];
  orders: OrderRecord[];
  tickets: SupportTicket[];
  contactMessages: ContactMessage[];
  newsletterSubscribers: NewsletterSubscriber[];
  managedUsers: ManagedUser[];
  addresses: UserAddress[];
  userProfile: UserProfile;
  coupons: DiscountCoupon[];
  giftCards: GiftCard[];
  loyaltyTomanPerPoint?: number;
  loyaltyRewardTiers?: LoyaltyRewardTier[];
  shippingMethods: ShippingMethod[];
  paymentGateways: PaymentGatewayConfig[];
  expenses: StoreExpense[];
  seoSettings: SeoSettings;
  appearance: SiteAppearanceConfig;
  content: EditableContentMap;
  cmsPages: CmsPage[];
  blogPosts?: BlogPost[];
  rmaRequests?: RmaRequest[];
  menus: MenuGroup[];
  mediaLibrary: MediaAsset[];
  abandonedCarts: AbandonedCartRecord[];
  scheduledBanners: ScheduledBanner[];
  securitySettings: SecuritySettings;
  smsSettings?: SmsSettings;
  activityLogs: SecurityLogEntry[];
  adminNotifications: AdminNotification[];
  ga4Config: Ga4Config;
  analyticsEvents: AnalyticsEvent[];
  wishlistIds: string[];
  cart: CartItem[];
  promoCode: string;
  activeLocale?: 'fa' | 'en';
  enTranslations?: Record<string, string>;
  externalApiSources?: ExternalApiSource[];
  syncVersion?: number;
}

export interface SiteBackupPayload {
  version: string;
  exportedAt: string;
  siteName: string;
  integrityHash?: string;
  data: {
    products: Product[];
    orders: OrderRecord[];
    tickets: SupportTicket[];
    managedUsers: ManagedUser[];
    addresses: UserAddress[];
    userProfile: UserProfile;
    paymentGateways: PaymentGatewayConfig[];
    seoSettings: SeoSettings;
    appearance: SiteAppearanceConfig;
    content: EditableContentMap;
    wishlistIds: string[];
    cart: CartItem[];
    promoCode: string;
    categories?: CategoryRecord[];
    coupons?: DiscountCoupon[];
    giftCards?: GiftCard[];
    loyaltyTomanPerPoint?: number;
    loyaltyRewardTiers?: LoyaltyRewardTier[];
    shippingMethods?: ShippingMethod[];
    cmsPages?: CmsPage[];
    blogPosts?: BlogPost[];
    rmaRequests?: RmaRequest[];
    menus?: MenuGroup[];
    contactMessages?: ContactMessage[];
    newsletterSubscribers?: NewsletterSubscriber[];
    expenses?: StoreExpense[];
    mediaLibrary?: MediaAsset[];
    abandonedCarts?: AbandonedCartRecord[];
    scheduledBanners?: ScheduledBanner[];
    securitySettings?: SecuritySettings;
    smsSettings?: SmsSettings;
    ga4Config?: Ga4Config;
    analyticsEvents?: AnalyticsEvent[];
    activityLogs?: SecurityLogEntry[];
    adminNotifications?: AdminNotification[];
    externalApiSources?: ExternalApiSource[];
    activeLocale?: 'fa' | 'en';
    enTranslations?: Record<string, string>;
  };
  secrets?: {
    passwordHashes?: Record<string, string>;
    ga4ApiSecret?: string;
    smsApiKey?: string;
    externalApiTokens?: Record<
      string,
      { authType: string; headerName?: string; secret: string }
    >;
    gatewayKeys?: Record<string, string>;
  };
}
