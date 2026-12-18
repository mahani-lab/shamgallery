import { EditableContentMap } from '../types/store';
import { buildElementorTemplateJson } from './storeLogic';

export interface ThemeFileEntry {
  path: string;
  content: string | Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure TypeScript PKZIP (Store / Method 0) archive generator.
 * Produces a valid .zip binary compatible with WordPress Theme Uploader, macOS, Windows, and unzip.
 */
export function buildZipArchive(files: ThemeFileEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes =
      typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
    const checksum = crc32(dataBytes);

    // Local File Header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (Store)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central Directory Header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(endRecord, cursor);
  return archive;
}

export function generateWordPressThemeFiles(content: EditableContentMap): ThemeFileEntry[] {
  const elementorJson = JSON.stringify(buildElementorTemplateJson(content, 'home'), null, 2);

  const styleCss = `/*
Theme Name: SHAM GALLERY
Theme URI: https://shamgallery.com
Author: SHAM GALLERY Atelier
Description: پوسته اختصاصی ووکامرس و المنتور شَـم گالری — طراحی لوکس راست‌به‌چپ (RTL) با تم آسمان شب و کرم ابریشمی
Version: 1.0.0
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
WC requires at least: 8.0
Text Domain: sham-gallery
*/

:root {
  --sham-midnight: #0A1830;
  --sham-ivory: #FAF5EC;
  --sham-silk: #F4ECE0;
  --sham-gold: #C99E67;
  --sham-gold-light: #E2C391;
  --sham-ink: #142542;
}

html, body {
  direction: rtl;
  font-family: 'Vazirmatn', system-ui, sans-serif;
  background-color: var(--sham-ivory);
  color: var(--sham-ink);
  margin: 0;
  padding: 0;
}

.font-editorial {
  font-family: 'Cormorant Garamond', Georgia, serif;
}

.sham-header {
  background: rgba(10, 24, 48, 0.92);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(201, 158, 103, 0.25);
  color: #fff;
  position: sticky;
  top: 0;
  z-index: 50;
}

.sham-header-inner {
  max-width: 1280px;
  margin: 0 auto;
  padding: 12px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.sham-nav-list {
  display: flex;
  list-style: none;
  gap: 24px;
  margin: 0;
  padding: 0;
}

.sham-nav-list a {
  color: rgba(255, 255, 255, 0.9);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
}

.sham-nav-list a:hover {
  color: #F5DFB5;
}

.sham-btn-gold {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 28px;
  border-radius: 999px;
  background: linear-gradient(135deg, #D9B785 0%, #C2965B 55%, #B5874B 100%);
  color: #fff;
  text-decoration: none;
  font-weight: 700;
  border: none;
  cursor: pointer;
}

.sham-card {
  background: rgba(255, 252, 247, 0.92);
  border: 1px solid rgba(201, 158, 103, 0.24);
  border-radius: 24px;
  padding: 24px;
  box-shadow: 0 12px 30px -14px rgba(15, 31, 61, 0.1);
}

.sham-container {
  max-width: 1280px;
  margin: 0 auto;
  padding: 32px 20px;
}

.woocommerce ul.products {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 20px;
}

@media (max-width: 900px) {
  .sham-nav-list { display: none; }
}
`;

  const functionsPhp = `<?php
/**
 * SHAM GALLERY Theme Functions
 */
if (!defined('ABSPATH')) {
    exit;
}

function sham_gallery_setup() {
    add_theme_support('title-tag');
    add_theme_support('post-thumbnails');
    add_theme_support('html5', array('search-form', 'comment-form', 'gallery', 'caption'));
    add_theme_support('woocommerce');
    add_theme_support('wc-product-gallery-zoom');
    add_theme_support('wc-product-gallery-lightbox');
    add_theme_support('wc-product-gallery-slider');

    register_nav_menus(array(
        'primary' => __('منوی اصلی هدر شَـم گالری', 'sham-gallery'),
        'footer'  => __('منوی فوتر شَـم گالری', 'sham-gallery'),
    ));
}
add_action('after_setup_theme', 'sham_gallery_setup');

function sham_gallery_enqueue_assets() {
    wp_enqueue_style(
        'sham-fonts',
        'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Vazirmatn:wght@300;400;500;600;700&display=swap',
        array(),
        null
    );
    wp_enqueue_style('sham-gallery-style', get_stylesheet_uri(), array('sham-fonts'), '1.0.0');
}
add_action('wp_enqueue_scripts', 'sham_gallery_enqueue_assets');

/**
 * Register custom staff roles compatible with WooCommerce & Elementor
 */
function sham_register_custom_roles() {
    add_role('sham_content_editor', __('ویرایشگر محتوای شَـم', 'sham-gallery'), array(
        'read' => true,
        'edit_posts' => true,
        'edit_pages' => true,
        'edit_published_pages' => true,
    ));
}
add_action('after_switch_theme', 'sham_register_custom_roles');
`;

  const headerPhp = `<!doctype html>
<html <?php language_attributes(); ?> dir="rtl">
<head>
  <meta charset="<?php bloginfo('charset'); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="sham-header">
  <div class="sham-header-inner">
    <nav aria-label="ناوبری اصلی">
      <?php
      if (has_nav_menu('primary')) {
          wp_nav_menu(array('theme_location' => 'primary', 'menu_class' => 'sham-nav-list', 'container' => false));
      } else {
          echo '<ul class="sham-nav-list">';
          echo '<li><a href="' . esc_url(home_url('/')) . '">' . esc_html('${content['nav.home']}') . '</a></li>';
          echo '<li><a href="' . esc_url(home_url('/shop')) . '">' . esc_html('${content['nav.products']}') . '</a></li>';
          echo '<li><a href="' . esc_url(home_url('/about')) . '">' . esc_html('${content['nav.about']}') . '</a></li>';
          echo '<li><a href="' . esc_url(home_url('/contact')) . '">' . esc_html('${content['nav.contact']}') . '</a></li>';
          echo '</ul>';
      }
      ?>
    </nav>

    <a href="<?php echo esc_url(home_url('/')); ?>" style="text-decoration:none;text-align:center;color:#F5DFB5;">
      <div class="font-editorial" style="font-size:24px;font-weight:600;letter-spacing:0.16em;">SHĀM</div>
      <div class="font-editorial" style="font-size:10px;letter-spacing:0.32em;opacity:0.85;">— GALLERY —</div>
    </a>

    <div style="display:flex;align-items:center;gap:14px;">
      <a href="<?php echo esc_url(home_url('/?s=')); ?>" style="color:#fff;text-decoration:none;">جستجو</a>
      <?php if (class_exists('WooCommerce')) : ?>
        <a href="<?php echo esc_url(wc_get_page_permalink('myaccount')); ?>" style="color:#fff;text-decoration:none;">حساب</a>
        <a href="<?php echo esc_url(wc_get_cart_url()); ?>" style="color:#F5DFB5;text-decoration:none;">
          سبد (<?php echo WC()->cart ? WC()->cart->get_cart_contents_count() : 0; ?>)
        </a>
      <?php endif; ?>
    </div>
  </div>
</header>
`;

  const footerPhp = `<footer style="background:#0A1830;color:rgba(255,255,255,0.85);padding:48px 24px;margin-top:64px;border-top:1px solid rgba(201,158,103,0.25);">
  <div class="sham-container" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:20px;">
    <div>
      <strong class="font-editorial" style="font-size:22px;color:#F5DFB5;">SHĀM GALLERY</strong>
      <p style="font-size:13px;opacity:0.8;margin-top:8px;">${content['footer.tagline']}</p>
    </div>
    <p style="font-size:12px;opacity:0.7;">${content['footer.copyright']}</p>
  </div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
`;

  const frontPagePhp = `<?php get_header(); ?>
<main>
  <?php if (have_posts()) : while (have_posts()) : the_post(); ?>
    <?php
    // If built with Elementor, render Elementor content; otherwise render default SHAM Hero + WooCommerce Showcase
    $content_raw = get_the_content();
    if (!empty(trim($content_raw))) {
        the_content();
    } else {
    ?>
      <section style="background:radial-gradient(circle at 30% 20%, #1B3662 0%, #0A1830 70%);color:#fff;padding:84px 24px;text-align:center;">
        <div class="sham-container">
          <p style="color:#E2C391;font-size:14px;">${content['hero.slide1.kicker']}</p>
          <h1 class="font-editorial" style="font-size:48px;margin:12px 0;">${content['hero.slide1.title']}</h1>
          <p style="max-width:560px;margin:0 auto 24px;opacity:0.88;">${content['hero.slide1.subtitle']}</p>
          <a href="<?php echo esc_url(home_url('/shop')); ?>" class="sham-btn-gold">${content['hero.slide1.cta']}</a>
        </div>
      </section>
      <section class="sham-container">
        <h2 style="text-align:center;margin-bottom:28px;">${content['curated.title']}</h2>
        <?php if (class_exists('WooCommerce')) { echo do_shortcode('[products limit="8" columns="4"]'); } ?>
      </section>
    <?php } ?>
  <?php endwhile; endif; ?>
</main>
<?php get_footer(); ?>
`;

  const pagePhp = `<?php get_header(); ?>
<main class="sham-container">
  <?php while (have_posts()) : the_post(); ?>
    <article <?php post_class('sham-card'); ?>>
      <?php the_content(); ?>
    </article>
  <?php endwhile; ?>
</main>
<?php get_footer(); ?>
`;

  const indexPhp = `<?php get_header(); ?>
<main class="sham-container">
  <?php if (have_posts()) : while (have_posts()) : the_post(); ?>
    <article <?php post_class('sham-card'); ?> style="margin-bottom:24px;">
      <h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
      <div><?php the_excerpt(); ?></div>
    </article>
  <?php endwhile; endif; ?>
</main>
<?php get_footer(); ?>
`;

  const woocommercePhp = `<?php get_header(); ?>
<main class="sham-container">
  <div class="sham-card">
    <?php woocommerce_content(); ?>
  </div>
</main>
<?php get_footer(); ?>
`;

  const readmeTxt = `=== SHAM GALLERY WordPress + WooCommerce + Elementor Theme ===
1. در پیشخوان وردپرس به مسیر «نمایش > پوسته‌ها > افزودن > بارگذاری پوسته» بروید و همین فایل ZIP را آپلود و فعال کنید.
2. افزونه‌های WooCommerce، Elementor و Persian WooCommerce را نصب کنید.
3. برای ویرایش بصری صفحه اصلی با المنتور، فایل elementor-home-template.json داخل این پوشه را از بخش «قالب‌ها > قالب‌های ذخیره شده > درون‌ریزی قالب‌ها» وارد کنید.
`;

  return [
    { path: 'sham-gallery/style.css', content: styleCss },
    { path: 'sham-gallery/functions.php', content: functionsPhp },
    { path: 'sham-gallery/header.php', content: headerPhp },
    { path: 'sham-gallery/footer.php', content: footerPhp },
    { path: 'sham-gallery/front-page.php', content: frontPagePhp },
    { path: 'sham-gallery/page.php', content: pagePhp },
    { path: 'sham-gallery/index.php', content: indexPhp },
    { path: 'sham-gallery/woocommerce.php', content: woocommercePhp },
    { path: 'sham-gallery/elementor-home-template.json', content: elementorJson },
    { path: 'sham-gallery/readme.txt', content: readmeTxt },
  ];
}

export function buildWordPressThemeZip(content: EditableContentMap): Uint8Array {
  return buildZipArchive(generateWordPressThemeFiles(content));
}
