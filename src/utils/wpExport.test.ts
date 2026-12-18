import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import {
  buildWordPressThemeZip,
  buildZipArchive,
  generateWordPressThemeFiles,
} from './wpExport';

test('generateWordPressThemeFiles creates all required WordPress, WooCommerce, and Elementor files', () => {
  const files = generateWordPressThemeFiles(DEFAULT_SITE_CONTENT);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('sham-gallery/style.css'));
  assert.ok(paths.includes('sham-gallery/functions.php'));
  assert.ok(paths.includes('sham-gallery/header.php'));
  assert.ok(paths.includes('sham-gallery/footer.php'));
  assert.ok(paths.includes('sham-gallery/front-page.php'));
  assert.ok(paths.includes('sham-gallery/woocommerce.php'));
  assert.ok(paths.includes('sham-gallery/elementor-home-template.json'));

  const functionsFile = files.find((f) => f.path === 'sham-gallery/functions.php');
  assert.ok(String(functionsFile?.content).includes("add_theme_support('woocommerce')"));
});

test('buildWordPressThemeZip produces a valid PKZIP archive with central directory', () => {
  const zip = buildWordPressThemeZip(DEFAULT_SITE_CONTENT);
  // PKZIP local header magic: 0x50 0x4B 0x03 0x04
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);

  // End of central directory signature 0x06054b50 near tail
  const tailOffset = zip.length - 22;
  assert.equal(zip[tailOffset], 0x50);
  assert.equal(zip[tailOffset + 1], 0x4b);
  assert.equal(zip[tailOffset + 2], 0x05);
  assert.equal(zip[tailOffset + 3], 0x06);
});

test('buildZipArchive handles empty and UTF-8 Persian filenames/content', () => {
  const zip = buildZipArchive([
    { path: 'test/سلام.txt', content: 'گالری شَـم' },
  ]);
  assert.ok(zip.length > 50);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
});
