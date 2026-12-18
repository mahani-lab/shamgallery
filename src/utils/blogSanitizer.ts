import type {
  BlogBlock,
  BlogBlockType,
  BlogColumnCell,
  BlogColumnItem,
  BlogPost,
  BlogRevision,
  PageId,
} from '../types/store';

const VALID_PAGE_IDS = new Set<PageId>([
  'home',
  'shop',
  'product',
  'cart',
  'checkout',
  'about',
  'contact',
  'account',
  'cms',
  'blog',
]);

/**
 * Strictly validates URLs used inside blog blocks, links, covers, videos, and buttons.
 * Rejects javascript:, data:, vbscript:, and unknown schemes.
 */
export function sanitizeBlogUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Reject control characters or whitespace-obfuscated schemes
  const compact = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    compact.startsWith('javascript:') ||
    compact.startsWith('vbscript:') ||
    compact.startsWith('data:')
  ) {
    return '';
  }
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/') || trimmed.startsWith('#')) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizePositivePx(value: unknown, min = 1, max = 4000): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function parseSafeVideoSource(rawUrl?: string):
  | { kind: 'video'; src: string }
  | { kind: 'embed'; src: string }
  | null {
  const safe = sanitizeBlogUrl(rawUrl);
  if (!safe) return null;

  if (safe.startsWith('/uploads/') || /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(safe)) {
    return { kind: 'video', src: safe };
  }

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'embed', src: `https://www.youtube.com/embed/${v}` };
      }
      const embedMatch = parsed.pathname.match(/^\/embed\/([a-zA-Z0-9_-]{6,20})/);
      if (embedMatch) {
        return { kind: 'embed', src: `https://www.youtube.com/embed/${embedMatch[1]}` };
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'embed', src: `https://www.youtube.com/embed/${id}` };
      }
    }
    if (host === 'vimeo.com') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id && /^\d{5,15}$/.test(id)) {
        return { kind: 'embed', src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (host === 'aparat.com') {
      const m = parsed.pathname.match(/^\/v\/([a-zA-Z0-9_-]{4,24})/);
      if (m) {
        return { kind: 'embed', src: `https://www.aparat.com/video/video/embed/videohash/${m[1]}/vt/frame` };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed) ? trimmed : fallback;
}

function makeBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeColumnItem(raw: unknown): BlogColumnItem {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const type =
    obj.type === 'heading' || obj.type === 'image' || obj.type === 'button'
      ? obj.type
      : 'paragraph';
  const align = obj.align === 'center' || obj.align === 'end' ? obj.align : 'start';
  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : makeBlockId('colitem'),
    type,
    text: typeof obj.text === 'string' ? obj.text : '',
    headingLevel: obj.headingLevel === 2 ? 2 : 3,
    imageUrl: sanitizeBlogUrl(typeof obj.imageUrl === 'string' ? obj.imageUrl : ''),
    alt: typeof obj.alt === 'string' ? obj.alt : '',
    buttonLabel: typeof obj.buttonLabel === 'string' ? obj.buttonLabel : '',
    buttonUrl: sanitizeBlogUrl(typeof obj.buttonUrl === 'string' ? obj.buttonUrl : ''),
    align,
  };
}

export function sanitizeBlogBlock(raw: unknown): BlogBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : makeBlockId();
  const align = obj.align === 'center' || obj.align === 'left' ? obj.align : 'right';
  const dir = obj.dir === 'rtl' || obj.dir === 'ltr' ? obj.dir : 'auto';
  const type = String(obj.type || '') as BlogBlockType;

  switch (type) {
    case 'paragraph':
      return {
        id,
        type: 'paragraph',
        align,
        dir,
        text: typeof obj.text === 'string' ? obj.text : '',
        bold: Boolean(obj.bold),
        italic: Boolean(obj.italic),
        dropCap: Boolean(obj.dropCap),
        linkUrl: sanitizeBlogUrl(typeof obj.linkUrl === 'string' ? obj.linkUrl : '') || undefined,
      };
    case 'heading': {
      const lvl = Number(obj.level);
      return {
        id,
        type: 'heading',
        align,
        dir,
        level: lvl === 1 || lvl === 3 ? lvl : 2,
        text: typeof obj.text === 'string' ? obj.text : '',
      };
    }
    case 'image':
      return {
        id,
        type: 'image',
        align,
        dir,
        url: sanitizeBlogUrl(typeof obj.url === 'string' ? obj.url : ''),
        thumbnailUrl: sanitizeBlogUrl(typeof obj.thumbnailUrl === 'string' ? obj.thumbnailUrl : '') || undefined,
        alt: typeof obj.alt === 'string' ? obj.alt : '',
        caption: typeof obj.caption === 'string' ? obj.caption : '',
        widthPx: sanitizePositivePx(obj.widthPx, 1, 2400),
        heightPx: sanitizePositivePx(obj.heightPx, 1, 2400),
        objectFit:
          obj.objectFit === 'contain' || obj.objectFit === 'fill' ? obj.objectFit : 'cover',
        borderRadiusPx:
          obj.borderRadiusPx !== undefined && obj.borderRadiusPx !== ''
            ? Math.max(0, Math.min(200, Math.round(Number(obj.borderRadiusPx) || 0)))
            : undefined,
      };
    case 'gallery': {
      const cols = Number(obj.columns);
      const itemsRaw = Array.isArray(obj.items) ? obj.items : [];
      return {
        id,
        type: 'gallery',
        align,
        dir,
        columns: cols === 3 || cols === 4 ? cols : 2,
        caption: typeof obj.caption === 'string' ? obj.caption : '',
        items: itemsRaw
          .map((it) => {
            const r = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
            return {
              id: typeof r.id === 'string' && r.id ? r.id : makeBlockId('gal'),
              url: sanitizeBlogUrl(typeof r.url === 'string' ? r.url : ''),
              thumbnailUrl:
                sanitizeBlogUrl(typeof r.thumbnailUrl === 'string' ? r.thumbnailUrl : '') ||
                undefined,
              alt: typeof r.alt === 'string' ? r.alt : '',
              caption: typeof r.caption === 'string' ? r.caption : '',
            };
          })
          .filter((it) => it.url !== ''),
      };
    }
    case 'video':
      return {
        id,
        type: 'video',
        align,
        dir,
        url: sanitizeBlogUrl(typeof obj.url === 'string' ? obj.url : ''),
        posterUrl: sanitizeBlogUrl(typeof obj.posterUrl === 'string' ? obj.posterUrl : '') || undefined,
        caption: typeof obj.caption === 'string' ? obj.caption : '',
        aspectRatio:
          obj.aspectRatio === '4:3' || obj.aspectRatio === '9:16' ? obj.aspectRatio : '16:9',
      };
    case 'link':
      return {
        id,
        type: 'link',
        align,
        dir,
        title: typeof obj.title === 'string' ? obj.title : '',
        url: sanitizeBlogUrl(typeof obj.url === 'string' ? obj.url : ''),
        description: typeof obj.description === 'string' ? obj.description : '',
        buttonLabel: typeof obj.buttonLabel === 'string' ? obj.buttonLabel : '',
      };
    case 'table': {
      const headersRaw = Array.isArray(obj.headers) ? obj.headers : ['ستون ۱', 'ستون ۲'];
      const headers = headersRaw.map((h) => String(h ?? ''));
      const rowsRaw = Array.isArray(obj.rows) ? obj.rows : [];
      const rows = rowsRaw.map((row) =>
        Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
      );
      return {
        id,
        type: 'table',
        align,
        dir,
        caption: typeof obj.caption === 'string' ? obj.caption : '',
        hasHeader: obj.hasHeader !== false,
        headers,
        rows,
      };
    }
    case 'quote':
      return {
        id,
        type: 'quote',
        align,
        dir,
        text: typeof obj.text === 'string' ? obj.text : '',
        citation: typeof obj.citation === 'string' ? obj.citation : '',
        variant: obj.variant === 'editorial' ? 'editorial' : 'gold-border',
      };
    case 'list':
      return {
        id,
        type: 'list',
        align,
        dir,
        ordered: Boolean(obj.ordered),
        items: Array.isArray(obj.items) ? obj.items.map((x) => String(x ?? '')) : [''],
      };
    case 'columns': {
      const colCount = obj.columnCount === 3 ? 3 : 2;
      const rawCols = Array.isArray(obj.columns) ? obj.columns : [];
      const columns: BlogColumnCell[] = [];
      for (let i = 0; i < colCount; i++) {
        const c = (rawCols[i] && typeof rawCols[i] === 'object'
          ? rawCols[i]
          : {}) as Record<string, unknown>;
        const items = Array.isArray(c.items) ? c.items.map(sanitizeColumnItem) : [];
        columns.push({
          id: typeof c.id === 'string' && c.id ? c.id : makeBlockId(`col${i}`),
          items,
        });
      }
      return {
        id,
        type: 'columns',
        align,
        dir,
        columnCount: colCount,
        columns,
      };
    }
    case 'divider':
      return {
        id,
        type: 'divider',
        align,
        dir,
        variant:
          obj.variant === 'dots' || obj.variant === 'subtle' ? obj.variant : 'gold-line',
      };
    case 'button': {
      const targetPage =
        typeof obj.targetPage === 'string' && VALID_PAGE_IDS.has(obj.targetPage as PageId)
          ? (obj.targetPage as PageId)
          : undefined;
      return {
        id,
        type: 'button',
        align,
        dir,
        label: typeof obj.label === 'string' ? obj.label : 'مشاهده',
        url: sanitizeBlogUrl(typeof obj.url === 'string' ? obj.url : '') || undefined,
        targetPage,
        productId: typeof obj.productId === 'string' ? obj.productId : undefined,
        variant:
          obj.variant === 'secondary' || obj.variant === 'gold' ? obj.variant : 'primary',
      };
    }
    case 'products':
      return {
        id,
        type: 'products',
        align,
        dir,
        title: typeof obj.title === 'string' ? obj.title : '',
        productIds: Array.isArray(obj.productIds)
          ? Array.from(new Set(obj.productIds.map((x) => String(x || '')).filter(Boolean)))
          : [],
        layout: obj.layout === 'row' ? 'row' : 'grid',
      };
    case 'collection':
      return {
        id,
        type: 'collection',
        align,
        dir,
        title: typeof obj.title === 'string' ? obj.title : '',
        subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
        categorySlug: typeof obj.categorySlug === 'string' ? obj.categorySlug : 'all',
        ctaLabel: typeof obj.ctaLabel === 'string' ? obj.ctaLabel : '',
        coverImage:
          sanitizeBlogUrl(typeof obj.coverImage === 'string' ? obj.coverImage : '') || undefined,
      };
    case 'banner': {
      const targetPage =
        typeof obj.targetPage === 'string' && VALID_PAGE_IDS.has(obj.targetPage as PageId)
          ? (obj.targetPage as PageId)
          : undefined;
      return {
        id,
        type: 'banner',
        align,
        dir,
        badge: typeof obj.badge === 'string' ? obj.badge : '',
        title: typeof obj.title === 'string' ? obj.title : '',
        subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
        ctaLabel: typeof obj.ctaLabel === 'string' ? obj.ctaLabel : '',
        ctaUrl: sanitizeBlogUrl(typeof obj.ctaUrl === 'string' ? obj.ctaUrl : '') || undefined,
        targetPage,
        bgColor: sanitizeHexColor(obj.bgColor, '#0A1830'),
        textColor: sanitizeHexColor(obj.textColor, '#F5DFB5'),
        imageUrl: sanitizeBlogUrl(typeof obj.imageUrl === 'string' ? obj.imageUrl : '') || undefined,
      };
    }
    case 'size-guide': {
      const headersRaw = Array.isArray(obj.headers)
        ? obj.headers
        : ['سایز', 'دور سینه (cm)', 'دور کمر (cm)', 'قد لباس (cm)'];
      const rowsRaw = Array.isArray(obj.rows) ? obj.rows : [];
      return {
        id,
        type: 'size-guide',
        align,
        dir,
        title: typeof obj.title === 'string' ? obj.title : 'راهنمای سایز و تن‌خور',
        note: typeof obj.note === 'string' ? obj.note : '',
        headers: headersRaw.map((h) => String(h ?? '')),
        rows: rowsRaw.map((row) =>
          Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
        ),
      };
    }
    default:
      return null;
  }
}

export function sanitizeBlogBlocks(blocks: unknown): BlogBlock[] {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .map(sanitizeBlogBlock)
    .filter((b): b is BlogBlock => b !== null);
}

export function createDefaultBlogBlock(type: BlogBlockType, locale: 'fa' | 'en' = 'fa'): BlogBlock {
  const id = makeBlockId();
  const isEn = locale === 'en';
  switch (type) {
    case 'paragraph':
      return { id, type: 'paragraph', text: '', align: isEn ? 'left' : 'right', dir: isEn ? 'ltr' : 'rtl' };
    case 'heading':
      return {
        id,
        type: 'heading',
        level: 2,
        text: isEn ? 'Section Heading' : 'عنوان بخش مقاله',
        align: isEn ? 'left' : 'right',
        dir: isEn ? 'ltr' : 'rtl',
      };
    case 'image':
      return { id, type: 'image', url: '', alt: '', caption: '', objectFit: 'cover', borderRadiusPx: 16 };
    case 'gallery':
      return { id, type: 'gallery', columns: 2, caption: '', items: [] };
    case 'video':
      return { id, type: 'video', url: '', caption: '', aspectRatio: '16:9' };
    case 'link':
      return {
        id,
        type: 'link',
        title: isEn ? 'Recommended Reference' : 'لینک پیشنهادی مطالعه',
        url: 'https://',
        description: '',
        buttonLabel: isEn ? 'Open Link' : 'مشاهده لینک',
      };
    case 'table':
      return {
        id,
        type: 'table',
        hasHeader: true,
        caption: '',
        headers: isEn ? ['Feature', 'Detail'] : ['ویژگی', 'توضیح'],
        rows: [isEn ? ['Fabric', '100% Natural Silk'] : ['جنس پارچه', 'ابریشم طبیعی و پشم مرینوس']],
      };
    case 'quote':
      return {
        id,
        type: 'quote',
        text: isEn ? 'Timeless style begins with thoughtful craftsmanship.' : 'اصالت پوشش از انتخاب پارچه و دوخت دقیق آغاز می‌شود.',
        citation: isEn ? 'SHĀM Studio' : 'آتلیه طراحی شَـم گالری',
        variant: 'gold-border',
      };
    case 'list':
      return {
        id,
        type: 'list',
        ordered: false,
        items: [isEn ? 'First highlight' : 'نکته اول', isEn ? 'Second highlight' : 'نکته دوم'],
      };
    case 'columns':
      return {
        id,
        type: 'columns',
        columnCount: 2,
        columns: [
          {
            id: makeBlockId('c1'),
            items: [
              {
                id: makeBlockId('ci1'),
                type: 'paragraph',
                text: isEn ? 'Left column narrative...' : 'متن ستون اول را اینجا بنویسید...',
              },
            ],
          },
          {
            id: makeBlockId('c2'),
            items: [
              {
                id: makeBlockId('ci2'),
                type: 'paragraph',
                text: isEn ? 'Right column narrative...' : 'متن ستون دوم را اینجا بنویسید...',
              },
            ],
          },
        ],
      };
    case 'divider':
      return { id, type: 'divider', variant: 'gold-line' };
    case 'button':
      return {
        id,
        type: 'button',
        label: isEn ? 'Explore Collection' : 'مشاهده کالکشن در فروشگاه',
        targetPage: 'shop',
        variant: 'primary',
        align: 'center',
      };
    case 'products':
      return {
        id,
        type: 'products',
        title: isEn ? 'Featured Pieces in This Story' : 'قطعات منتخب معرفی‌شده در این مقاله',
        productIds: [],
        layout: 'grid',
      };
    case 'collection':
      return {
        id,
        type: 'collection',
        title: isEn ? 'Signature Collection' : 'معرفی کالکشن منتخب شَـم',
        subtitle: isEn ? 'Curated luxury silhouettes' : 'منتخبی از طراحی‌های فصلی با الیاف طبیعی',
        categorySlug: 'women',
        ctaLabel: isEn ? 'Shop Collection' : 'مشاهده کالکشن',
      };
    case 'banner':
      return {
        id,
        type: 'banner',
        badge: isEn ? 'Editorial Campaign' : 'پیشنهاد ویژه تحریریه',
        title: isEn ? 'New Season Arrival' : 'رونمایی از کالکشن جدید فصل',
        subtitle: isEn ? 'Discover limited hand-tailored editions.' : 'طراحی محدود آتلیه با ارسال ویژه و بسته‌بندی اختصاصی',
        ctaLabel: isEn ? 'View Shop' : 'ورود به فروشگاه',
        targetPage: 'shop',
        bgColor: '#0A1830',
        textColor: '#F5DFB5',
      };
    case 'size-guide':
      return {
        id,
        type: 'size-guide',
        title: isEn ? 'Garment Size Guide (cm)' : 'راهنمای سایز و اندازه‌گیری (سانتی‌متر)',
        note: isEn ? 'Measurements are taken flat in cm.' : 'تمامی اندازه‌ها بر حسب سانتی‌متر و روی لباس خوابانده اندازه‌گیری شده‌اند.',
        headers: isEn
          ? ['Size', 'Chest', 'Waist', 'Length']
          : ['سایز', 'دور سینه', 'دور کمر', 'قد لباس'],
        rows: [
          ['S (36)', '90 - 94', '70 - 74', '112'],
          ['M (38-40)', '95 - 100', '75 - 80', '114'],
          ['L (42-44)', '101 - 108', '81 - 88', '116'],
        ],
      };
  }
}

export function extractPlainTextFromBlocks(blocks?: BlogBlock[]): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case 'paragraph':
      case 'heading':
        if (b.text) parts.push(b.text);
        break;
      case 'quote':
        if (b.text) parts.push(b.text);
        if (b.citation) parts.push(b.citation);
        break;
      case 'list':
        parts.push(b.items.filter(Boolean).join(' '));
        break;
      case 'table':
      case 'size-guide':
        if (b.headers.length) parts.push(b.headers.join(' '));
        for (const r of b.rows) parts.push(r.join(' '));
        break;
      case 'columns':
        for (const col of b.columns) {
          for (const item of col.items) {
            if (item.text) parts.push(item.text);
          }
        }
        break;
      case 'image':
        if (b.caption) parts.push(b.caption);
        break;
      case 'banner':
      case 'collection':
        if (b.title) parts.push(b.title);
        if (b.subtitle) parts.push(b.subtitle);
        break;
      case 'link':
        if (b.title) parts.push(b.title);
        if (b.description) parts.push(b.description);
        break;
      default:
        break;
    }
  }
  return parts.join('\n\n').trim();
}

export function blocksFromPlainContent(content: string, locale: 'fa' | 'en' = 'fa'): BlogBlock[] {
  const paragraphs = (content || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) {
    return [createDefaultBlogBlock('paragraph', locale)];
  }
  return paragraphs.map((p, idx) => ({
    id: `blk-migrated-${idx + 1}`,
    type: 'paragraph' as const,
    text: p,
    align: locale === 'en' ? 'left' : 'right',
    dir: locale === 'en' ? 'ltr' : 'rtl',
  }));
}

export function isBlogPostPubliclyVisible(post: BlogPost, nowMs = Date.now()): boolean {
  if (!post) return false;
  if (post.status === 'published') return true;
  if (post.status === 'scheduled') {
    if (!post.scheduledAt) return false;
    const schedMs = Date.parse(post.scheduledAt);
    return Number.isFinite(schedMs) && schedMs <= nowMs;
  }
  return false;
}

export function estimateBlogPostReadingMinutes(post: Pick<BlogPost, 'content' | 'blocks'>): number {
  const blockText = extractPlainTextFromBlocks(post.blocks);
  const combined = `${post.content || ''} ${blockText}`.trim();
  const words = combined.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

export function sanitizeBlogPostRecord(raw: unknown): BlogPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `blog-${Date.now()}`;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const slugRaw = typeof obj.slug === 'string' ? obj.slug.trim() : '';
  const slug =
    slugRaw
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || id;
  const locale = obj.locale === 'en' ? 'en' : 'fa';
  const dir = obj.dir === 'ltr' || (obj.dir !== 'rtl' && locale === 'en') ? 'ltr' : 'rtl';
  const blocks = Array.isArray(obj.blocks) ? sanitizeBlogBlocks(obj.blocks) : undefined;
  const derivedText = blocks ? extractPlainTextFromBlocks(blocks) : '';
  const content =
    typeof obj.content === 'string' && obj.content.trim()
      ? obj.content.trim()
      : derivedText;
  const excerpt =
    typeof obj.excerpt === 'string' && obj.excerpt.trim()
      ? obj.excerpt.trim()
      : content
        ? `${content.slice(0, 150)}${content.length > 150 ? '...' : ''}`
        : '';

  const status =
    obj.status === 'draft' || obj.status === 'scheduled' ? obj.status : 'published';
  const revisionsRaw = Array.isArray(obj.revisions) ? obj.revisions : [];
  const revisions: BlogRevision[] = revisionsRaw
    .slice(0, 20)
    .map((rev) => {
      const r = (rev && typeof rev === 'object' ? rev : {}) as Record<string, unknown>;
      return {
        id: typeof r.id === 'string' && r.id ? r.id : makeBlockId('rev'),
        savedAt: typeof r.savedAt === 'string' ? r.savedAt : '',
        savedAtIso: typeof r.savedAtIso === 'string' ? r.savedAtIso : new Date().toISOString(),
        author: typeof r.author === 'string' ? r.author : 'تحریریه شَـم گالری',
        note: typeof r.note === 'string' ? r.note : undefined,
        title: typeof r.title === 'string' ? r.title : title,
        excerpt: typeof r.excerpt === 'string' ? r.excerpt : '',
        content: typeof r.content === 'string' ? r.content : '',
        status: r.status === 'draft' || r.status === 'scheduled' ? r.status : 'published',
        blocks: Array.isArray(r.blocks) ? sanitizeBlogBlocks(r.blocks) : undefined,
      };
    });

  return {
    id,
    slug,
    title: title || 'مقاله بدون عنوان',
    excerpt,
    content,
    ...(blocks ? { blocks } : {}),
    category: typeof obj.category === 'string' && obj.category.trim() ? obj.category.trim() : 'استایل و ست',
    tags: Array.isArray(obj.tags) ? obj.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    author: typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : 'تحریریه شَـم گالری',
    coverImage: sanitizeBlogUrl(typeof obj.coverImage === 'string' ? obj.coverImage : ''),
    coverThumbnailUrl:
      sanitizeBlogUrl(typeof obj.coverThumbnailUrl === 'string' ? obj.coverThumbnailUrl : '') ||
      undefined,
    coverAlt: typeof obj.coverAlt === 'string' ? obj.coverAlt.trim() : undefined,
    ogImage: sanitizeBlogUrl(typeof obj.ogImage === 'string' ? obj.ogImage : '') || undefined,
    mediaFrame: obj.mediaFrame as BlogPost['mediaFrame'],
    publishedAt: typeof obj.publishedAt === 'string' && obj.publishedAt ? obj.publishedAt : new Date().toISOString().slice(0, 10),
    scheduledAt: typeof obj.scheduledAt === 'string' && obj.scheduledAt ? obj.scheduledAt : undefined,
    createdAtIso: typeof obj.createdAtIso === 'string' ? obj.createdAtIso : new Date().toISOString(),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    autoSavedAt: typeof obj.autoSavedAt === 'string' ? obj.autoSavedAt : undefined,
    status,
    locale,
    dir,
    featured: Boolean(obj.featured),
    readingTimeMinutes:
      typeof obj.readingTimeMinutes === 'number' && obj.readingTimeMinutes > 0
        ? Math.round(obj.readingTimeMinutes)
        : estimateBlogPostReadingMinutes({ content, blocks }),
    seoTitle: typeof obj.seoTitle === 'string' && obj.seoTitle.trim() ? obj.seoTitle.trim() : undefined,
    seoDescription:
      typeof obj.seoDescription === 'string' && obj.seoDescription.trim()
        ? obj.seoDescription.trim()
        : undefined,
    relatedProductIds: Array.isArray(obj.relatedProductIds)
      ? Array.from(new Set(obj.relatedProductIds.map((x) => String(x || '')).filter(Boolean)))
      : [],
    revisions: revisions.length > 0 ? revisions : undefined,
  };
}
