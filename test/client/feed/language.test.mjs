import test from 'node:test';
import assert from 'node:assert/strict';
import { bookLanguageFlag, coverLanguageCodes } from '../../../public/js/content/book-languages.js';

test('all supported languages have named flags and localized tooltips', () => {
  for (const code of coverLanguageCodes) {
    assert.match(bookLanguageFlag(code), /data-tooltip="[^"]+"[^>]*><img src="https:\/\/flagcdn\.com\/w40\/[a-z]{2}\.png"/);
  }
  assert.match(bookLanguageFlag('en', 'bg'), /data-tooltip="английски"/i);
});
