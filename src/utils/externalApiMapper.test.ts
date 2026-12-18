import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExternalApiSource } from '../types/store.ts';
import {
  buildStoreProductFromMappedItem,
  computeMappedPricing,
  getByDotPath,
  isPrivateIpAddress,
  mapExternalItemsToProducts,
  validateExternalApiUrl,
} from './externalApiMapper.ts';

test('validateExternalApiUrl blocks localhost, private IPs, and non-HTTP schemes', () => {
  assert.equal(validateExternalApiUrl('http://localhost:3000/api').ok, false);
  assert.equal(validateExternalApiUrl('http://127.0.0.1/products').ok, false);
  assert.equal(validateExternalApiUrl('http://192.168.1.10/wc').ok, false);
  assert.equal(validateExternalApiUrl('http://169.254.169.254/latest').ok, false);
  assert.equal(validateExternalApiUrl('ftp://example.com/file').ok, false);
  assert.equal(validateExternalApiUrl('https://dummyjson.com/products').ok, true);

  assert.equal(isPrivateIpAddress('10.0.0.5'), true);
  assert.equal(isPrivateIpAddress('172.16.4.1'), true);
  assert.equal(isPrivateIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIpAddress('8.8.8.8'), false);
});

test('getByDotPath resolves nested objects and array indices', () => {
  const sample = {
    prices: { price: '1250000' },
    images: [{ src: 'https://cdn.example.com/1.jpg' }],
  };
  assert.equal(getByDotPath(sample, 'prices.price'), '1250000');
  assert.equal(getByDotPath(sample, 'images.0.src'), 'https://cdn.example.com/1.jpg');
  assert.equal(getByDotPath(sample, 'images.5.src'), undefined);
});

test('computeMappedPricing applies multiplier, percentage + fixed markup, rounding, and discount', () => {
  // $50 * 65,000 = 3,250,000 + 20% markup = 3,900,000 + 100,000 fixed = 4,000,000 -> 25% discount = 3,000,000
  const priced = computeMappedPricing(50, undefined, {
    currencyMultiplier: 65000,
    markupPercent: 20,
    fixedMarkup: 100000,
    discountPercent: 25,
    roundToNearest: 10000,
  });
  assert.equal(priced.originalPrice, 4000000);
  assert.equal(priced.price, 3000000);
  assert.equal(priced.discountPercent, 25);
});

test('mapExternalItemsToProducts normalizes HTML, images, and pricing into Store Product', () => {
  const source: ExternalApiSource = {
    id: 'src-dummy',
    name: 'فروشگاه همکار',
    preset: 'dummyjson',
    endpointUrl: 'https://dummyjson.com/products',
    method: 'GET',
    authType: 'none',
    active: true,
    defaultCategory: 'accessories',
    defaultPublishStatus: 'published',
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
    pricingRule: {
      currencyMultiplier: 60000,
      markupPercent: 10,
      fixedMarkup: 0,
      discountPercent: 15,
      roundToNearest: 1000,
    },
  };

  const mapped = mapExternalItemsToProducts(
    {
      products: [
        {
          id: 77,
          title: 'ساعت کلاسیک طلایی',
          brand: 'Sham Partner',
          description: '<p>طراحی <strong>استیل ضدزنگ</strong> بند حصیری</p>',
          price: 100,
          thumbnail: 'https://cdn.example.com/watch.jpg',
          images: ['https://cdn.example.com/watch-2.jpg'],
          category: 'mens-watches',
          stock: 6,
          sku: 'WCH-77',
        },
      ],
    },
    source
  );

  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].externalId, '77');
  assert.equal(mapped[0].category, 'accessories');
  assert.equal(mapped[0].description, 'طراحی استیل ضدزنگ بند حصیری');
  assert.equal(mapped[0].originalPrice, 6600000);
  assert.equal(mapped[0].price, 5610000);
  assert.equal(mapped[0].discountPercent, 15);

  const storeProd = buildStoreProductFromMappedItem(mapped[0], source);
  assert.equal(storeProd.externalSourceId, 'src-dummy');
  assert.equal(storeProd.externalProductId, '77');
  assert.equal(storeProd.inStock, true);
  assert.equal(storeProd.price, 5610000);
});
