import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocalUploadUrl,
  MAX_ADMIN_UPLOAD_BYTES,
  sanitizeUploadedExtension,
  validateUploadFile,
} from './mediaUpload';

test('isLocalUploadUrl allows only clean local upload filenames', () => {
  assert.equal(isLocalUploadUrl('/uploads/170000-abc123.png'), true);
  assert.equal(isLocalUploadUrl('/uploads/banner_1.webp'), true);
  assert.equal(isLocalUploadUrl('/uploads/../secret.txt'), false);
  assert.equal(isLocalUploadUrl('/uploads/nested/img.png'), false);
  assert.equal(isLocalUploadUrl('https://example.com/img.png'), false);
  assert.equal(isLocalUploadUrl(''), false);
});

test('sanitizeUploadedExtension derives safe image and video extensions', () => {
  assert.equal(sanitizeUploadedExtension('photo.PNG', 'image/png'), '.png');
  assert.equal(sanitizeUploadedExtension('hero.jpeg', 'image/jpeg'), '.jpg');
  assert.equal(sanitizeUploadedExtension('clip.bin', 'video/webm'), '.webm');
  assert.equal(sanitizeUploadedExtension('badfile.exe', 'application/octet-stream'), '.png');
  assert.equal(sanitizeUploadedExtension('avatar.webp', 'application/octet-stream'), '.webp');
});

test('validateUploadFile validates size, empty files, and supported media formats', () => {
  assert.equal(
    validateUploadFile({ name: 'hero.jpg', size: 1024 * 500, type: 'image/jpeg' }).ok,
    true
  );
  assert.equal(
    validateUploadFile({ name: 'empty.png', size: 0, type: 'image/png' }).ok,
    false
  );
  assert.equal(
    validateUploadFile({ name: 'huge.png', size: MAX_ADMIN_UPLOAD_BYTES + 1, type: 'image/png' }).ok,
    false
  );
  assert.equal(
    validateUploadFile({ name: 'script.js', size: 200, type: 'application/javascript' }).ok,
    false
  );
});
