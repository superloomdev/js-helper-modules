// Info: Carbon Design System v11 reference template profile.
//
// Default export is a frozen profile with four schemes (white, g10, g90, g100)
// generated from pinned @carbon packages, with Carbon's own glyphs from
// @carbon/icons as icon literals. Each scheme is a complete Themer template
// with every contract key.
// `adaptive` declares the classes the Themer accepts for this profile (v9);
// `brands` ships the sample brand layers.
import white from './data/white.js';
import g10 from './data/g10.js';
import g90 from './data/g90.js';
import g100 from './data/g100.js';
import brands from './brands.js';

export default Object.freeze({
  id: 'carbon-v11',
  contract_version: 1,
  reference: {
    themes: '@carbon/themes@11.88.0',
    type: '@carbon/type@11.73.0',
    motion: '@carbon/motion@11.59.0',
    layout: '@carbon/layout@11.65.0',
    via: '@carbon/react@1.123.0',
    commit: '472442bb88ab79334bf413b51665615cb06d44bd',
    icons: '@carbon/icons@11.94.0'
  },
  adaptive: {
    options: ['auto', 'fixed', 'platform.ios', 'platform.android', 'form.compact', 'form.medium']
  },
  schemes: {
    white: white,
    g10: g10,
    g90: g90,
    g100: g100
  },
  brands: brands
});
