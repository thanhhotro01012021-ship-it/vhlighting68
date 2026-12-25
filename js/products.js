// Shared by the catalogue and the Node regression test in tools/.
const ProductSearch = (() => {
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd').toLowerCase().replace(/(\d)\s+(w|v|k|mm|cm|m|a)\b/g, '$1$2').replace(/\s+/g, ' ').trim();
  const compact = value => normalize(value).replace(/[^a-z0-9]/g, '');
  const familyKey = value => normalize(value).replace(/\b\d+(?:[.,]\d+)?(?:w|v|k|mm|cm|m|a)\b/g, '')
    .split(/\s+/).filter(word => word && !['den', 'he'].includes(word)).sort().join(' ');
  const families = (query, products) => {
    const key = familyKey(query);
    return key ? products.filter(product => familyKey(product.name) === key) : [];
  };
  // Garden lamps only: the workbook writes 12/24/220V, 12/24V/220V, 24V-220V, 24VDC...; show 12V/24V/220V.
  const gardenVoltage = label => /^\d+V?(?:[/-]\d+V?)*(?:DC)?$/i.test(label ?? '')
    ? label.match(/\d+/g).map(value => value + 'V').join('/') + (/DC$/i.test(label) ? ' DC' : '') : label;
  const fields = (product, variant, labels = []) => [product.name, variant.name, product.code, variant.code,
    ...(product.legacy_codes || []), ...labels,
    variant.power_w != null ? `${variant.power_w}${variant.power_unit || 'W'}` : '',
    variant.voltage_label, variant.voltage_v != null ? `${variant.voltage_v}V` : '', variant.light_color,
    variant.specifications?.dimensions].filter(value => value != null && value !== 'đang cập nhật');
  const matches = (query, product, variant, labels) => {
    const text = normalize(fields(product, variant, labels).join(' '));
    return normalize(query).split(/\s+/).filter(Boolean).every(word => text.includes(word))
      || [product.code, variant.code, ...(product.legacy_codes || [])].some(code =>
        code && code !== 'đang cập nhật' && compact(query) && compact(code).includes(compact(query)));
  };
  const rank = (query, product, variant) => {
    const name = normalize(product.name + ' ' + (variant.name || ''));
    return normalize(query).split(/\s+/).filter(Boolean).reduce((score, word) => score + (name.includes(word) ? 1 : 0), 0);
  };
  const powerLabel = (value, unit) => {
    if (value == null || normalize(value) === 'dang cap nhat' || String(value).trim() === '') return '';
    const raw = String(value).trim().replace(/\s+/g, '').replace(/w$/i, '');
    if (!/^\d+(?:[.,]\d+)?(?:[x×]\d+(?:[.,]\d+)?)?$/i.test(raw)) return '';
    return raw.replace(/×/g, 'x').replace(/\./g, ',') + ' ' + (unit && normalize(unit) !== 'dang cap nhat' ? unit.toUpperCase() : 'W');
  };
  return { normalize, compact, matches, rank, families, powerLabel, gardenVoltage };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ProductSearch;

(() => {
  if (typeof document === 'undefined') return;
  'use strict';
  const MISSING = 'đang cập nhật';
  const PAGE_SIZE = 24;
  const $ = id => document.getElementById(id);
  const base = new URL('../', document.currentScript.src);
  const asset = path => {
    const url = new URL(path, base);
    if (/\.(?:webp|jpe?g|png|svg)$/i.test(url.pathname)) url.searchParams.set('v', /\/dkled\/garden\//.test(url.pathname) ? '20261225-white' : '20261209');
    return url.href;
  };
  const escape = value => String(value ?? MISSING).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { normalize, compact } = ProductSearch;
  const known = value => value !== null && value !== undefined && value !== '' && value !== MISSING;
  const variants = product => product.variants || [product];
  const money = amount => amount.toLocaleString('vi-VN') + 'đ';
  const priceText = version => !version.price ? 'Giá: Inbox Zalo'
    : money(version.price.amount) + (version.price.rgb_amount ? ' (RGB: ' + money(version.price.rgb_amount) + ')' : '');
  const cardPrice = versions => {
    const amounts = versions.filter(v => v.price).map(v => v.price.amount);
    return amounts.length ? money(Math.min(...amounts)) : 'Giá: Inbox Zalo';
  };
  const powerKey = p => ProductSearch.powerLabel(p.power_w, p.power_unit) || MISSING;
  const voltageKey = p => p.voltage_label ?? (typeof p.voltage_v === 'number' ? `${p.voltage_v} V` : p.voltage_v ?? MISSING);
  const voltageChoices = p => {
    if (typeof p.voltage_v === 'number') return [p.voltage_v + ' V'];
    const voltage = voltageKey(p).replace(/V DC$/, 'V');
    if (/pin/i.test(voltage)) return [];
    return /^(?:\d+\s*V?\s*\/\s*)*\d+V$/i.test(voltage) || /^(?:\d+\s*V?\s*\/\s*)+\d+\s*V$/i.test(voltage)
      ? voltage.split('/').map(part => parseInt(part, 10) + ' V') : [voltage];
  };
  const colorChoices = p => known(p.light_color) ? p.light_color.split('/').map(color => color.trim()) : [];
  // Colour names as printed in the LED catalogue.
  const LED_COLORS = { RED: ['Đỏ', '#e5191f'], YELOW: ['Vàng', '#ffc400'], GREEN: ['Xanh lá', '#19b536'], BLUE: ['Xanh dương', '#1450e6'],
    'ICE BLUE': ['Xanh băng', '#7fdcff'], PINK: ['Hồng', '#ff5fae'], PURPLE: ['Tím', '#8a2be2'], 'MARS GREEN': ['Xanh ngọc', '#19d3b0'],
    ORANGE: ['Vàng cam', '#ff8a00'], LEMON: ['Vàng chanh', '#e8f03a'], '3000K': ['3000K', '#ffd9a0'], '4000K': ['4000K', '#fff0d2'], '6500K': ['6500K', '#eef5ff'] };
  const DECORATIVE = 'den-trang-tri';
  const GARDEN = 'den-san-vuon,den-ngoai-that,den-cot-nha,den-pha-hat';
  let products = [], categories = [], categoryRedirects = {};
  let bestSellers = [], responsiveMedia = {}, gardenImages = {};
  const productMedia = new Map();
  const aluminumDrawingCache = new Map();
  // Agent03 approved these exact catalogue variants; never reuse a cached rejected drawing.
  const approvedAluminumDrawings = new Map([
    ['508-VH', new Set(['pdf3-p1-01', 'pdf3-p1-02'])],
    ['509-VH', new Set(['pdf3-p1-03', 'pdf3-p1-04'])],
    ['601-VH', new Set(['pdf3-p1-05'])],
    ['789N-VH', new Set(['pdf3-p1-07'])],
    ['789C-VH', new Set(['pdf3-p1-08'])],
    ['2020N-VH', new Set(['pdf3-p2-32'])],
    ['10035C-VH', new Set(['pdf3-p3-57'])],
    ['10035N-VH', new Set(['pdf3-p3-58'])],
    ['12035C-VH', new Set(['pdf3-p3-59'])],
    ['617-VH', new Set(['pdf3-p2-34'])],
    ['619-VH', new Set(['pdf3-p2-33'])],
    ['5961-VH', new Set(['nhom-5961-vh'])],
    ['3010C-VH', new Set(['pdf3-p2-37'])],
    ['20050C-VH', new Set(['nhom-20050c-vh'])],
    ['7676N-VH', new Set(['nhom-7676n-vh'])],
    ['10270N-VH', new Set(['nhom-10270n-vh'])],
    ['5013XT-VH', new Set(['pdf4-p3-09'])],
    ['2313XT-VH', new Set(['pdf4-p2-05'])],
    ['1513XT-VH', new Set(['pdf4-p1-03'])],
    ['7575N-VH', new Set(['nhom-7575n-vh'])],
    ['2013XT-VH', new Set(['pdf4-p1-04'])],
    ['3013XT-VH', new Set(['pdf4-p2-06'])],
    ['3810-VH', new Set(['pdf4-p4-15'])],
    ['6868-VH', new Set(['pdf4-p1-01'])],
    ['5013LG-VH', new Set(['pdf4-p3-12'])],
    ['3030V-VH', new Set(['pdf4-p4-14'])],
    ['2013C-VH', new Set(['pdf4-p2-07'])],
    ['3013C-VH', new Set(['pdf4-p2-08'])],
    ['1714N-VH', new Set(['pdf3-p2-22'])],
    ['640-VH', new Set(['pdf3-p1-18'])],
    ['618-VH', new Set(['pdf3-p2-27'])],
    ['2109-VH', new Set(['pdf3-p2-23'])],
    ['510-VH', new Set(['pdf3-p2-26'])],
    ['605-VH', new Set(['pdf3-p2-29'])],
    ['3020N-VH', new Set(['pdf3-p2-38'])],
    ['3020C-VH', new Set(['pdf3-p3-41'])],
    ['3535C-VH', new Set(['pdf3-p3-43'])],
    ['5020N-VH', new Set(['pdf3-p3-44'])],
    ['5035N-VH', new Set(['pdf3-p3-46'])],
    ['5010C-VH', new Set(['pdf3-p3-47'])],
    ['5020C-VH', new Set(['pdf3-p3-49'])],
    ['7035N-VH', new Set(['pdf3-p3-50'])],
    ['5035C-VH', new Set(['pdf3-p3-51'])],
    ['7035C-VH', new Set(['pdf3-p3-53'])],
    ['7535N-VH', new Set(['pdf3-p3-54'])],
    ['7635C-VH', new Set(['pdf3-p3-55'])],
    ['15050N-VH', new Set(['nhom-15050n-vh'])],
    ['20050N-VH', new Set(['nhom-20050n-vh'])],
    ['5070N-VH', new Set(['nhom-5070n-vh'])],
    ['15050C-VH', new Set(['nhom-15050c-vh'])],
    ['3760-VH', new Set(['nhom-3760-vh'])],
    ['4010N-VH', new Set(['pdf3-p3-42'])],
    ['2010N-VH', new Set(['pdf3-p2-30'])],
    ['505-VH', new Set(['pdf3-p2-28'])],
    ['1010C-VH', new Set(['pdf3-p1-11'])],
    ['1010GN-VH', new Set(['pdf3-p1-15'])],
    ['2010C-VH', new Set(['pdf3-p2-31'])],
    ['3010N-VH', new Set(['pdf3-p2-36'])],
    ['4010C-VH', new Set(['pdf3-p3-45'])],
    ['3535N-VH', new Set(['pdf3-p2-40'])],
    ['1609-VH', new Set(['pdf3-p1-19'])],
    ['1010N-VH', new Set(['pdf3-p1-10'])],
    ['325-VH', new Set(['pdf4-p4-13'])]
  ]);
  let categoryNames = new Map();
  const LED_STRIPS = 'led-12v,led-24v,led-220v,led-ip68,led-neon';
  const LED_SUPPLIES = 'nguon-led';
  const LED_ACCESSORIES = 'phu-kien-led';
  const PLASTER = 'nhom-phao-thach-cao';
  const CORNER = 'nhom-goc';
  const aluminumGroups = ['nhom', 'led-thanh-nhom', PLASTER, CORNER, 'phu-kien-nhom'];
  const priorityGroups = [
    [LED_STRIPS, 'Dây LED'],
    [LED_SUPPLIES, 'Nguồn LED 12V/24V'],
    ['ray-nam-cham', 'Hệ ray nam châm'],
    ['nhom', 'Hệ nhôm định hình'],
    ['den-am-tran', 'Đèn âm trần Spotlight'],
    ['den-trang-tri', 'Đèn trang trí'],
    [GARDEN, 'Đèn sân vườn và ngoại thất'],
    ['quat-tran', 'Quạt trần trang trí'],
    [LED_ACCESSORIES, 'Phụ kiện LED']
  ];
  const aluminumLinks = [[PLASTER, 'Nhôm phào thạch cao'], [CORNER, 'Nhôm góc'], ['phu-kien-nhom', 'Phụ kiện thanh nhôm']];
  const inCategory = (product, slugs, variant = product) => {
    const category = variant.category || product.category;
    const subcategory = variant.subcategory || (category === product.category ? product.subcategory : '');
    // Wall lamps come from the garden workbook but are sold under decorative lighting.
    if (category === 'den-san-vuon' && subcategory === DECORATIVE) return ['den-cot-nha', DECORATIVE].some(slug => slugs.split(',').includes(slug) && slugs !== GARDEN);
    if (slugs === GARDEN) return GARDEN.split(',').includes(category) || GARDEN.split(',').includes(subcategory);
    return slugs.split(',').some(slug => category === slug || subcategory === slug
      || (slug === 'den-cot-nha' && category === 'den-san-vuon' && (variant.evidence || product.evidence)?.sheet === 'TRỤ TƯỜNG')
      || (slug === 'nhom' && aluminumGroups.includes(category)));
  };
  const isAluminum = (product, selected = product) => inCategory(product, 'nhom', selected);
  const groupLabel = (product, variant = product) => categoryNames.get(variant.subcategory)
    || (variant.category && categoryNames.get(variant.category))
    || categoryNames.get(product.subcategory) || categoryNames.get(product.category);
  const categoryUrl = slug => {
    if (slug === 'quat-tran') return asset('catalogue/?group=quat-tran#quat-tran');
    if (slug === LED_ACCESSORIES) return asset('san-pham/phu-kien-led.html');
    const url = new URL('san-pham/', base);
    if (slug) url.search = '?category=' + slug;
    return url.href;
  };
  const arrowIcon = "<svg class=\"vh-inline-icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#b18b56\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex:none\"><path d=\"M5 19 19 5M7 5h12v12\"/></svg>";
  const backIcon = "<svg class=\"vh-inline-icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#b18b56\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex:none\"><path d=\"M21 12H3M9 6l-6 6 6 6\"/></svg>";
  const plasterUrl = asset('san-pham/nhom-phao-thach-cao.html');
  const categoryLink = (slug, name) => '<a href="' + escape(slug === PLASTER ? plasterUrl : categoryUrl(slug)) + '">' + escape(name) + (slug === '' ? ' ' + arrowIcon : '') + '</a>';

  function initCatalogueMenu() {
    const menu = $('catalogue-menu');
    if (!menu) return;
    const images = ['day-led', 'nguon-led', 'ray-nam-cham', 'led-thanh-nhom', 'den-am-tran', 'den-trang-tri', 'den-san-vuon', 'quat-tran', 'phu-kien'];
    menu.innerHTML = priorityGroups.map(([slug, name], index) => {
      const main = '<a class="catalogue-category" href="' + escape(categoryUrl(slug)) + '"><span class="category-photo"><img src="' + escape(asset('assets/categories/card-' + images[index] + '.jpg')) + '" alt="" width="1200" height="800" loading="lazy" decoding="async"></span><span>' + escape(name) + '</span></a>';
      return '<section>' + main + '</section>';
    }).join('') + '<section class="catalogue-all">' + categoryLink('', 'Danh mục đầy đủ') + '</section>';
    const details = menu.closest('details');
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && details.open && !document.querySelector('dialog[open]')) {
        details.open = false;
        details.querySelector('summary').focus();
      }
    });
    document.addEventListener('click', event => { if (!details.contains(event.target)) details.open = false; });
  }

  function detailUrl(product, selected) {
    const url = new URL('san-pham/' + encodeURIComponent(product.id) + '.html', base);
    if (selected && product.variants) url.searchParams.set('variant', selected.id);
    return url.href;
  }

  function specRows(product, selected) {
    const specs = selected.specifications || {};
    const dimensions = ['Kích thước', specs.dimensions];
    const protection = ['IP kháng nước', specs.ip_rating];
    const material = ['Chất liệu', specs.material];
    const warranty = ['Bảo hành', specs.warranty];
    if (isAluminum(product, selected)) return [dimensions, material, warranty];
    if (inCategory(product, LED_SUPPLIES, selected) || /^(?:(?:bo )?nguon|driver)\b/.test(normalize(selected.name || product.name))) {
      const amps = selected.output_current_a ?? specs.output_current_a;
      const current = known(amps) && !/A\s*$/i.test(String(amps)) ? amps + ' A' : amps;
      return [
        ['Điện áp đầu ra', voltageKey(selected)], ['Công suất', powerKey(selected)], ['Dòng đầu ra', current],
        ['Loại đầu ra', selected.output_type ?? specs.output_type], ['Điện áp đầu vào', selected.input_voltage ?? specs.input_voltage],
        protection, dimensions, material, warranty
      ];
    }
    return [
      ['Công suất', powerKey(selected)], ['Điện áp', voltageKey(selected)], ['Góc chiếu', specs.beam_angle],
      ['Ra', specs.cri], ['Lumen/W', specs.luminous_efficacy], ['Quang thông', specs.luminous_flux], protection,
      dimensions, ['Lỗ khoét', specs.cutout], ['Chip LED', specs.led_chip], material,
      ['Ánh sáng', selected.light_color], warranty, ['Nguồn', specs.driver],
      ['Đế cột', specs.pole_base], ['Đầu cột', specs.pole_head], ['Khung móng', specs.foundation_frame]
    ];
  }

  function cardSpecs(product) {
    const versions = variants(product);
    const powers = versions.filter(v => known(v.power_w));
    const units = new Set(powers.map(v => v.power_unit));
    const unique = values => [...new Set(values.filter(known))];
    const powerLabels = unique(powers.map(powerKey));
    if (powerLabels.length > 1 && units.size === 1 && powers.every(v => typeof v.power_w === 'number')) {
      const watts = powers.map(v => v.power_w);
      powerLabels.splice(0, powerLabels.length, Math.min(...watts) + '–' + Math.max(...watts) + ' ' + powers[0].power_unit);
    }
    const summary = [
      powerLabels.join(' / '),
      unique(versions.map(v => v.specifications?.ip_rating)).join(' / '),
      unique(versions.map(voltageKey)).join(' · ')
    ].filter(Boolean);
    return summary.length ? summary : unique(specRows(product, product).map(([, value]) => value)).slice(0, 3);
  }

  function imageSource(path, width, height) {
    const media = responsiveMedia[path];
    return {
      src: asset(media?.src || path),
      srcset: media?.src2x ? `${asset(media.src)} 1x, ${asset(media.src2x)} 2x` : '',
      width: media?.width || width,
      height: media?.height || height
    };
  }

  function productImage(path, width, height) {
    const image = imageSource(path, width, height);
    return '<img src="' + escape(image.src) + '"'
      + (image.srcset ? ' srcset="' + escape(image.srcset) + '"' : '')
      + ' alt="" loading="lazy" decoding="async" width="' + escape(image.width) + '" height="' + escape(image.height) + '">';
  }

  const productCode = (product, selected) => selected.code === undefined ? product.code : selected.code;
  const variantMedia = (product, selected) => productMedia.get(product.id)?.get(selected.id);
  const photoFor = (product, selected) => selected.display_image || variantMedia(product, selected)?.photo?.path || selected.images?.[0];

  const aluminumCardCodes = new Set(["10035C-VH","10035N-VH","1010C-VH","1010GN-VH","1010N-VH","10270N-VH","12035C-VH","15050C-VH","15050N-VH","1513XT-VH","1609-VH","1714N-VH","20050C-VH","20050N-VH","2010C-VH","2010N-VH","2013C-VH","2013XT-VH","2020N-VH","2109-VH","2313XT-VH","3010C-VH","3010N-VH","3013C-VH","3013XT-VH","3020C-VH","3020N-VH","3030V-VH","325-VH","3535C-VH","3535N-VH","3760-VH","3810-VH","4010C-VH","4010N-VH","5010C-VH","5013LG-VH","5013XT-VH","5020C-VH","5020N-VH","5035C-VH","5035N-VH","505-VH","5070N-VH","508-VH","509-VH","510-VH","5961-VH","601-VH","605-VH","617-VH","618-VH","619-VH","640-VH","6868-VH","7035C-VH","7035N-VH","7535N-VH","7575N-VH","7635C-VH","7676N-VH","789C-VH","789N-VH"]);
  const listingPhoto = (product, selected) => {
    const code = String(productCode(product, selected) || '').trim().toUpperCase();
    const namedDrawings = { '319-VH': 'pdf3-p1-12', '688-VH': 'pdf3-p1-14' };
    return isAluminum(product, selected) && (aluminumCardCodes.has(code) || namedDrawings[code])
      ? 'assets/img/nhom/mat-cat/' + (namedDrawings[code] || code) + '.svg' : photoFor(product, selected);
  };

  // Each colour of an LED strip is its own card; the detail page offers all colours of that strip.
  const isColored = product => variants(product).length > 1 && LED_STRIPS.split(',').includes(product.category);
  const colorName = (product, version) => product.name.replace(/ \(.*$/, '') + ' · ' + version.display_label;

  // "DSV-01 ĐẦU ĐÈN SÂN VƯỜN LED" reads "Đầu đèn sân vườn LED" in chat messages.
  function readableName(name) {
    if (name !== name.toUpperCase() || !/[^\x00-\x7f]/.test(name)) return name.replace(/ \(\d+ màu ánh sáng\)$/, '');
    const text = name.replace(/^(?:[A-Z]+-?\d+[A-Z]? (?:- )?|GC - )/, '').toLowerCase()
      .replace(/\b(?:led|cob|smd|rgb|cnc|abs|vh|ltv|ltum?|[a-z]+\d+(?:-n)?|\d+v)\b/g, word => word.toUpperCase());
    return text[0].toUpperCase() + text.slice(1);
  }

  const colorDot = version => LED_COLORS[version.light_color] ? '<span class="color-dot" style="background:' + LED_COLORS[version.light_color][1] + '"></span>' : '';

  function card(product, selected = product, filtered = false) {
    const url = escape(detailUrl(product, filtered ? selected : null));
    const pillar = (selected.evidence || product.evidence)?.sheet === 'TRỤ TƯỜNG';
    const diffuserCover = selected.id === 'pdf2-p2-12';
    const photo = diffuserCover ? 'assets/v2/hero/six-slides/01-diffuser-owner.png'
      : listingPhoto(product, selected) || listingPhoto(product, product);
    const image = pillar && (selected.evidence || product.evidence)?.row !== 4 ? null : photo;
    const info = filtered && !isColored(product) ? specRows(product, selected).map(([, value]) => value).filter(known).slice(0, 3) : cardSpecs(product);
    const code = productCode(product, selected);
    const name = pillar && known(code) ? 'Đèn LED trụ tường ngoài trời ' + code : filtered && isColored(product) ? colorName(product, selected) : (filtered && selected.name || product.name);
    const showCode = variants(product).length === 1 || filtered;
    return '<article class="product-card' + (image ? '' : ' no-photo') + '">'
      + (image ? '<a href="' + url + '" tabindex="-1" aria-hidden="true">' + productImage(image, diffuserCover ? 960 : 400, diffuserCover ? 960 : 300) + '</a>' : '')
      + '<div class="product-card-body"><p class="card-group">' + escape(groupLabel(product, selected))
      + '</p>' + (showCode ? '<p class="product-code">' + escape(known(code) ? 'Mã: ' + code : 'Mã đang cập nhật') + '</p>' : '')
      + '<h3><a href="' + url + '">' + escape(name)
      + '</a></h3>' + (info.length ? '<p class="spec-preview">' + escape(info.join(' · ')) + '</p>' : '')
      + (isColored(product) ? '<p class="card-colors">' + product.variants.map(colorDot).join('') + '<span>' + product.variants.length + ' lựa chọn màu</span></p>' : '')
      + '<p class="card-price">' + cardPrice(filtered ? [selected] : variants(product)) + '</p>'
      + '<a class="card-link" href="' + url + '" aria-label="Xem chi tiết ' + escape(name) + '">Xem chi tiết ' + arrowIcon + '</a></div></article>';
  }

  function featuredItems(group, category = group.category) {
    const items = group.productIds.map(id => {
      const product = products.find(p => p.id === id || p.variants?.some(v => v.id === id));
      if (!product || !inCategory(product, group.category) || !inCategory(product, category)) return '';
      const selected = variants(product).find(v => v.id === id) || variants(product)[0];
      const code = productCode(product, selected);
      if (!known(code)) return '';
      const photo = listingPhoto(product, selected) || selected.technical_drawings?.[0];
      const specs = specRows(product, selected).map(([, value]) => value).filter(known).slice(0, 3);
      return '<li><a class="featured-product" href="' + escape(detailUrl(product, selected)) + '">'
        + (photo ? productImage(photo, 400, 300) : '') + '<span><strong>' + escape(selected.name || product.name)
        + '</strong><small>' + escape(code) + '</small>'
        + (specs.length ? '<small>' + escape(specs.join(' · ')) + '</small>' : '') + '</span></a></li>';
    }).filter(Boolean);
    return items.length ? '<ul>' + items.join('') + '</ul>' : '';
  }

  function ledSupplyLink(group) {
    return group.id === 'led-va-nguon' && !products.some(p => p.category === LED_SUPPLIES)
      ? '<a class="featured-group-link" href="' + asset('nguon-led/') + '">Xem nguồn LED 12V/24V tham khảo ' + arrowIcon + '</a>' : '';
  }

  function renderFeatured(category) {
    const section = $('catalogue-featured');
    section.innerHTML = category ? bestSellers.map(group => {
      const items = featuredItems(group, category);
      return items ? '<div class="featured-group"><h2>Mẫu đại diện · ' + escape(group.title) + '</h2>'
        + items + ledSupplyLink(group) + '</div>' : '';
    }).join('') : '';
    section.hidden = !section.childElementCount;
  }

  function initListing() {
    let visible = PAGE_SIZE;
    const controls = ['category', 'type', 'power', 'voltage', 'color'];
    const categorySelect = $('category');
    const search = $('search');
    search.placeholder = 'VD: ray nam châm, VH-CV-01';
    const families = document.createElement('section');
    families.className = 'search-families';
    families.setAttribute('aria-label', 'Dòng sản phẩm phù hợp');
    families.hidden = true;
    $('product-grid').before(families);
    const groupNames = new Map([...categoryNames].map(([slug, label]) =>
      [compact(label), slug === 'led-thanh-nhom' ? 'nhom' : slug]));
    for (const [label, slug] of [
      ['ray nam cham', 'ray-nam-cham'], ['thanh nhom', 'nhom'], ['led thanh nhom', 'nhom'],
      ['san vuon', GARDEN], ['day led', categoryRedirects['day-led']?.join(',') || LED_STRIPS]
    ]) groupNames.set(compact(label), slug);
    const layout = document.querySelector('.catalogue-layout');
    const desktopFilters = matchMedia('(min-width: 701px)');
    const fitFilters = () => { layout.querySelector('.product-filters').open = desktopFilters.matches; };
    fitFilters();
    desktopFilters.addEventListener('change', fitFilters);
    categorySelect.length = 1;
    const mainSlugs = new Set(priorityGroups.map(([slug]) => slug));
    for (const [slug, name] of priorityGroups) categorySelect.add(new Option(name, slug));
    const aluminumOptgroup = document.createElement('optgroup');
    aluminumOptgroup.label = 'Hệ nhôm định hình';
    for (const [slug, name] of aluminumLinks) aluminumOptgroup.append(new Option(name, slug));
    categorySelect.append(aluminumOptgroup);
    // Legacy categories are still resolved for direct links.

    function refreshOptions(group) {
      const groupVariants = products.flatMap(product => variants(product)
        .filter(variant => (!group || inCategory(product, group, variant))
          && (!$('type').value || typeOf(product) === $('type').value)));
      const choices = { power: groupVariants.map(powerKey), voltage: groupVariants.flatMap(voltageChoices), color: groupVariants.flatMap(colorChoices) };
      for (const key of ['power', 'voltage', 'color']) {
        const previous = $(key).value;
        const sorted = [...new Set(choices[key].filter(known))].sort((a, b) => String(a).localeCompare(String(b), 'vi', { numeric: true }));
        $(key).length = 1;
        for (const value of sorted) $(key).add(new Option(key === 'voltage' && group === GARDEN ? value.replace(/ V$/, 'V') : key === 'color' && LED_COLORS[value]?.[0] || value, value));
        $(key).value = sorted.includes(previous) ? previous : '';
      }
    }
    // LED types are the catalogue categories, garden lamp types the sheets of the owner's price workbook, decorative types the start of the product name.
    const typeName = product => LED_STRIPS.split(',').includes(product.category) ? categoryNames.get(product.category) : inCategory(product, DECORATIVE)
      ? (product.category === DECORATIVE ? product.name.split(' trang trí')[0] : 'Đèn tường ngoài trời')
      : (product.evidence.sheet[0] + product.evidence.sheet.slice(1).toLowerCase()).replace(/^Led /, 'LED ').replace('luxury', 'Luxury');
    const typeOf = product => normalize(typeName(product)).replace(/\s+/g, '-');
    const typeButtons = $('garden-types');
    function fillTypes(group) {
      if (typeButtons.dataset.group === group) return;
      typeButtons.dataset.group = group;
      const items = [GARDEN, DECORATIVE, LED_STRIPS].includes(group) ? products.filter(product => inCategory(product, group)) : [];
      let types = new Map();
      for (const product of items) {
        const type = types.get(typeOf(product)) || { name: typeName(product), count: 0, image: imageSource(product.images[0]).src };
        type.count += isColored(product) ? product.variants.length : 1;
        types.set(typeOf(product), type);
      }
      if (group === DECORATIVE) types = new Map([...types].sort((a, b) => b[1].count - a[1].count));
      $('type').length = 1;
      for (const [value, { name }] of types) $('type').add(new Option(name, value));
      typeButtons.innerHTML = [['', { name: 'Tất cả', count: [...types.values()].reduce((sum, type) => sum + type.count, 0) }], ...types]
        .map(([value, { name, count, image }]) => '<button type="button" data-type="' + escape(value) + '">'
          + '<span class="type-photo">' + (image ? '<img src="' + escape(image) + '" alt="" width="64" height="48" loading="lazy" decoding="async">' : '') + '</span>'
          + '<b>' + escape(name) + '</b><small>' + count + ' mẫu</small></button>').join('');
      typeButtons.hidden = $('type').hidden = $('type').labels[0].hidden = !items.length;
    }
    typeButtons.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      $('type').value = button.dataset.type;
      change(true);
    };
    function syncTypes(group) {
      fillTypes(group);
      for (const button of typeButtons.children) {
        const active = button.dataset.type === $('type').value;
        button.setAttribute('aria-pressed', active);
        if (active) typeButtons.scrollLeft = button.offsetLeft - typeButtons.offsetLeft - 20;
      }
    }
    refreshOptions('');

    // Chat apps read only static HTML, so groups and lamp types have their own page (xem-*.html) to share.
    const shareDirectory = () => location.pathname.replace(/[^/]*$/, '');
    const shareNames = new Map([[LED_STRIPS, 'day-led'], [GARDEN, 'den-san-vuon']]);
    function shareSlug(group) {
      if (!group || !products.some(product => variants(product).some(variant => inCategory(product, group, variant)))) return '';
      return shareNames.get(group) || (group.includes(',') ? '' : group);
    }
    function sharedFilters() {
      const slug = /\/xem-([a-z\d-]+?)(?:\.html)?$/.exec(location.pathname)?.[1];
      if (!slug) return {};
      const union = [...shareNames].find(([, name]) => name === slug)?.[0];
      if (union || categoryNames.has(slug)) return { category: union || slug };
      const category = [GARDEN, DECORATIVE].find(group => products.some(product => inCategory(product, group) && typeOf(product) === slug));
      return category ? { category, type: slug } : {};
    }

    function readUrl({ keepSearch = false } = {}) {
      const url = new URL(location.href);
      const params = url.searchParams;
      for (const [key, value] of Object.entries(sharedFilters())) if (!params.has(key)) params.set(key, value);
      const requested = params.get('category') || '';
      const verifiedPillar = requested === 'den-cot-nha';
      // Nguồn LED 12/24V has its own category. The v1 alias pointed to 48V track supplies.
      const outdoorAliases = GARDEN.split(',');
      const requestedSlugs = requested.split(',').filter(Boolean);
      const hasOutdoor = requestedSlugs.some(slug => outdoorAliases.includes(slug));
      const resolved = verifiedPillar ? ['den-cot-nha'] : [...new Set(requestedSlugs.flatMap(slug => outdoorAliases.includes(slug) ? outdoorAliases :
        slug === LED_SUPPLIES || slug === PLASTER || slug === CORNER ? [slug] : categoryRedirects[slug] || [slug]))];
      // LED categories are types inside the LED strip group, so single-category links open that type.
      const isLed = resolved.length && resolved.every(slug => LED_STRIPS.split(',').includes(slug));
      if (isLed && resolved.length === 1 && !params.get('type')) params.set('type', resolved[0]);
      const group = isLed ? LED_STRIPS : !verifiedPillar && hasOutdoor && resolved.every(slug => outdoorAliases.includes(slug)) ? GARDEN : resolved.join(',');
      if (group !== requested) {
        params.set('category', group);
        history.replaceState(null, '', url);
      }
      categorySelect.querySelector('[data-legacy-union]')?.remove();
      if (group && ![...categorySelect.options].some(o => o.value === group) && resolved.every(slug => categoryNames.has(slug))) {
        const option = new Option(resolved.map(slug => categoryNames.get(slug)).join(' + '), group);
        option.dataset.legacyUnion = 'true';
        categorySelect.add(option);
      }
      const query = params.get('q') || '';
      if (!keepSearch) search.value = query;
      categorySelect.value = group;
      fillTypes(group);
      refreshOptions(categorySelect.value);
      for (const key of controls) {
        let value = key === 'category' ? group : params.get(key) || '';
        if (key === 'voltage') {
          const numeric = value.match(/^\s*(\d+(?:\.\d+)?)\s*v?\s*$/i);
          if (numeric) {
            value = numeric[1] + ' V';
            if (![...$(key).options].some(o => o.value === value)) $(key).add(new Option(value, value));
          }
        }
        $(key).value = [...$(key).options].some(o => o.value === value) ? value : '';
      }
      return query;
    }

    function writeUrl(commit = false) {
      const url = new URL(location.href);
      for (const [key, value] of [['q', search.value.trim()], ...controls.map(k => [k, $(k).value])]) {
        if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
      }
      const shared = $('type').value || shareSlug(categorySelect.value);
      url.pathname = shareDirectory() + (shared ? 'xem-' + shared + '.html' : '');
      if (shared) for (const key of ['category', 'type']) url.searchParams.delete(key);
      if (url.href !== location.href) history[commit ? 'pushState' : 'replaceState'](null, '', url);
    }

    function render() {
      const query = normalize(search.value.trim());
      const namedFamilies = ProductSearch.families(query, products);
      const supplyPhrase = /^(?:(?:bo )?nguon|driver)(?:\s+led)?\b/.exec(query);
      const group = categorySelect.value;
      const sourceOnly = !!supplyPhrase || group === LED_SUPPLIES;
      syncTypes(group);
      refreshOptions(group);
      const voltage = $('voltage').value;
      writeUrl();
      let exactCode = compact(query);
      if (exactCode.startsWith('dk') && products.some(p => variants(p).some(v => known(productCode(p, v)) && compact(productCode(p, v)) === 'vh' + exactCode.slice(2)))) exactCode = 'vh' + exactCode.slice(2);
      const namedGroup = groupNames.get(exactCode);
      const supplyVoltage = supplyPhrase && !namedGroup && query.match(/\b(\d+(?:\.\d+)?)\s*v\b/)?.[1];
      const tokens = (supplyPhrase ? query.slice(supplyPhrase[0].length).replace(/\b\d+(?:\.\d+)?\s*v\b/, '') : query)
        .split(/\s+/).filter(Boolean);
      const isSupply = (product, variant) => {
        if (product.category === LED_SUPPLIES) return Number(variant.voltage_v) !== 48 && Number(supplyVoltage) !== 48;
        return product.category === 'ray-nam-cham' && namedGroup !== LED_SUPPLIES && group !== LED_SUPPLIES
          && /\b(?:nguon|driver)\b/.test(normalize(variant.name || product.name));
      };
      const codeQuery = exactCode && products.some(product =>
        variants(product).some(v => known(productCode(product, v)) && compact(productCode(product, v)) === exactCode)
          || (product.legacy_codes || []).some(code => compact(code) === exactCode));
      const matchesText = (product, variant) => {
        const code = productCode(product, variant);
        if (codeQuery) return (known(code) && compact(code) === exactCode)
          || (product.legacy_codes || []).some(legacy => compact(legacy) === exactCode);
        return !tokens.length || ProductSearch.matches(tokens.join(' '), product, variant,
          [groupLabel(product, variant), categoryNames.get(variant.category || product.category)])
          || (known(code) && exactCode && compact(code).includes(exactCode));
      };
      const matchesVariant = (product, variant) => (!group || inCategory(product, group, variant))
        && (!$('type').value || typeOf(product) === $('type').value)
        && (!namedFamilies.length || namedFamilies.includes(product))
        && (!namedGroup || inCategory(product, namedGroup, variant))
        && (!sourceOnly || isSupply(product, variant))
        && (namedGroup || matchesText(product, variant))
        && (!$('power').value || powerKey(variant) === $('power').value)
        // An exact catalogue name can include a voltage that differs from a model's documented output.
        && (!supplyVoltage || voltageChoices(variant).includes(supplyVoltage + ' V')
          || (product.category === LED_SUPPLIES && normalize(product.name) === query))
        && (!$('color').value || colorChoices(variant).includes($('color').value));
      const matches = [];
      const hasFilters = !!($('power').value || voltage || $('color').value || supplyVoltage);
      for (const product of products) {
        const matching = variants(product).filter(v => matchesVariant(product, v)
          && (!voltage || voltageChoices(v).includes(voltage)));
        const selected = (exactCode && matching.find(v => known(v.code) && compact(v.code) === exactCode)) || matching[0];
        const score = Math.max(0, ...matching.map(v => ProductSearch.rank(query, product, v)));
        if (query && !codeQuery) {
          matching.sort((a, b) => (Number(a.power_w) || 0) - (Number(b.power_w) || 0));
          for (const variant of matching) matches.push({ product, selected: variant, score });
        } else if (!codeQuery && isColored(product)) {
          for (const variant of matching) matches.push({ product, selected: variant, score });
        } else if (selected) matches.push({ product, selected, score });
      }
      if (query && !codeQuery) matches.sort((a, b) => b.score - a.score);
      const matchedFamilies = [...new Set(matches.map(item => item.product))];
      families.hidden = !query || !!codeQuery || !matchedFamilies.length;
      families.innerHTML = families.hidden ? '' : '<h2>Dòng sản phẩm</h2>' + matchedFamilies.slice(0, PAGE_SIZE).map(product => {
        const url = new URL(shareDirectory(), location.href);
        url.searchParams.set('q', product.name);
        const count = matches.filter(item => item.product === product).length;
        return '<div class="search-family"><div><h3>' + escape(product.name) + '</h3><p>'
          + count + ' lựa chọn phù hợp / ' + variants(product).length + ' lựa chọn trong dòng</p></div>'
          + '<a href="' + escape(url.href) + '">Xem cả dòng ' + arrowIcon + '</a></div>';
      }).join('');
      $('product-grid').classList.remove('is-loading');
      $('product-grid').classList.toggle('search-results', !!query);
      renderFeatured(!query && !hasFilters && !$('type').value ? group : '');
      const currentGroup = categorySelect.selectedOptions[0]?.textContent;
      $('listing-title').textContent = $('type').value ? $('type').selectedOptions[0].textContent : group ? currentGroup : 'Danh mục sản phẩm';
      const subgroups = $('aluminum-subgroups');
      subgroups.hidden = (group || namedGroup) !== 'nhom';
      let previousLabel;
      $('product-grid').innerHTML = matches.slice(0, visible).map(({ product, selected }) => {
        const label = query && !codeQuery ? product.name : groupLabel(product, selected);
        const heading = label && label !== previousLabel && label !== currentGroup ? '<h2 class="catalogue-group-heading">'
          + escape(label) + '</h2>' : '';
        previousLabel = label;
        return heading + card(product, selected, hasFilters || !!query || isColored(product) || !!group && !inCategory(product, group));
      }).join('');
      // Request visible first-row photos promptly; keep off-screen cards lazy.
      for (const image of $('product-grid').querySelectorAll('img')) {
        const bounds = image.getBoundingClientRect();
        if (bounds.bottom > 0 && bounds.top < innerHeight) {
          image.loading = 'eager';
          image.fetchPriority = 'high';
        }
      }
      $('result-count').textContent = matches.length + (query && !codeQuery ? ' lựa chọn · ' + matchedFamilies.length + ' dòng sản phẩm' : ' sản phẩm')
        + (matches.length > visible ? ' · Hiển thị ' + visible : '');
      const filterCount = controls.filter(key => $(key).value).length;
      $('filter-count').textContent = filterCount ? '(' + filterCount + ')' : '';
      $('load-more').hidden = visible >= matches.length;

      const requestedVoltage = Number(supplyVoltage || parseFloat(voltage)) || '';
      const missingSupply = sourceOnly && !matches.length;
      const requestedGroup = group || namedGroup;
      const missingGroup = requestedGroup && !products.some(p => variants(p)
        .some(v => inCategory(p, requestedGroup, v) && known(productCode(p, v))));
      $('empty-state').hidden = matches.length > 0 && !missingGroup;
      $('empty-reset').hidden = matches.length > 0;
      const showSupplyReference = missingSupply && (!group || group === LED_SUPPLIES)
        && ['', 12, 24].includes(requestedVoltage);
      const groupName = missingSupply && requestedVoltage ? 'Nguồn ' + requestedVoltage + 'V'
        : categoryNames.get(requestedGroup) || (missingSupply ? 'Nguồn LED' : '');
      $('empty-title').textContent = missingSupply || missingGroup
        ? 'Chưa có mẫu đã xác nhận' : 'Chưa tìm thấy sản phẩm phù hợp';
      $('empty-description').textContent = missingSupply || missingGroup
        ? 'Gửi nhu cầu để VH LIGHTING kiểm tra mẫu phù hợp.'
        : 'Thử đổi từ khóa hoặc xóa bộ lọc.';
      const consultation = $('empty-consult');
      consultation.hidden = !(missingSupply || missingGroup);
      consultation.href = 'https://zalo.me/0877933362?text=' + encodeURIComponent('Xin tư vấn mẫu ' + groupName + '.');
      const referenceLink = $('empty-reference');
      referenceLink.hidden = !showSupplyReference;
      if (showSupplyReference) {
        const reference = new URL('nguon-led/', base);
        if (requestedVoltage) reference.searchParams.set('voltage', requestedVoltage);
        referenceLink.href = reference.href;
      }
    }

    const change = commit => { visible = PAGE_SIZE; writeUrl(commit); render(); };
    search.oninput = () => change(false);
    $('product-search').onsubmit = event => { event.preventDefault(); change(true); };
    controls.forEach(key => { $(key).onchange = () => change(true); });
    const reset = () => { search.value = ''; controls.forEach(key => { $(key).value = ''; }); change(true); search.focus(); };
    $('reset-filters').onclick = reset;
    $('empty-reset').onclick = reset;
    $('load-more').onclick = () => {
      const oldCount = $('product-grid').querySelectorAll('.product-card').length;
      visible += PAGE_SIZE;
      render();
      $('product-grid').querySelectorAll('.product-card')[oldCount]?.querySelector('h3 a')?.focus();
    };
    window.onpopstate = () => { readUrl(); visible = PAGE_SIZE; render(); };
    const urlQuery = readUrl({ keepSearch: true });
    if (search.value !== urlQuery) writeUrl();
    render();
  }


  function readableSourceLines(lines) {
    const joined = [];
    for (const raw of lines.flatMap(line => line.split(/\r?\n/))) {
      const line = raw.trim().replace(/(Dim thông)\s*·\s*(minh)/i, '$1 $2');
      if (!line || /(?:giá\s*(?:bán|lẻ|chẵn\s*hộp|đại\s*lý|sỉ|niêm\s*yết)|mua\s*(?:lẻ|chẵn)\s*hộp|chiết\s*khấu|\bVND\b|VNĐ|\d\s*(?:₫|đồng))/iu.test(line)) continue;
      const previous = joined.at(-1) || '';
      const continuation = (/lumen\s*\/$/i.test(previous) && /^mét(?:\s|$|[·.,])/iu.test(line))
        || (/\bCRI\s*(?:[<>≥≤=]\s*)?$/i.test(previous) && /^(?:[<>≥≤=]\s*)?\d+(?:[.,]\d+)?$/u.test(line))
        || (/(?:NGÂM TRONG|NGAM TRONG)$/i.test(previous) && /^NƯỚC(?:\s|$)/i.test(line))
        || (/\d(?:[.,]\d+)?\s*$/u.test(previous) && /^(?:mm|cm|m|W(?:\/m)?|V|lm(?:\/m)?|K)$/u.test(line.trim()))
        || (/rẻ$/i.test(previous) && /^trên thị trường$/i.test(line))
        || (/·$/.test(previous) && /^(?:Vỏ\s|chuẩn IP68|CRI\s|NGÂM TRONG|\d+x\d+$|LED ĐUỔI)/i.test(line))
        || (/(?:chống|IP68)$/i.test(previous) && /^(?:hắt )?nước\b/i.test(line))
        || (/chống hắt nước$/i.test(previous) && /^IP\d{2}\b/i.test(line))
        || (/chứng$/i.test(previous) && /^nhận\s/i.test(line))
        || (/ánh sáng(?: đặc)?$/i.test(previous) && /^(?:đặc biệt|biệt|mịn)\b/i.test(line))
        || (/đặc biệt$/i.test(previous) && /^\d+\s*K$/i.test(line))
        || (/\(thương$/i.test(previous) && /^hiệu\s/i.test(line))
        || (/đổi$/i.test(previous) && /^màu mịn\b/i.test(line))
        || (/giảm ánh$/i.test(previous) && /^sáng\s/i.test(line))
        || (/silicon$/i.test(previous) && /^đặc\s/i.test(line))
        || (/·\s*(?:orange|lemon)$/i.test(previous) && /^yelow\s/i.test(line))
        || (/·\s*mars$/i.test(previous) && /^green\s/i.test(line));
      if (continuation) joined[joined.length - 1] = previous + ' ' + line;
      else joined.push(line);
    }
    return joined;
  }

  function initPlaster(hasDesignMedia) {
    const models = products.flatMap(product => {
      const selected = variants(product).find(variant => inCategory(product, PLASTER, variant));
      return selected ? [{ product, selected }] : [];
    });
    models.sort((a, b) => (a.selected.evidence?.page || 0) - (b.selected.evidence?.page || 0)
      || (a.selected.evidence?.region?.[1] || 0) - (b.selected.evidence?.region?.[1] || 0)
      || (a.selected.evidence?.region?.[0] || 0) - (b.selected.evidence?.region?.[0] || 0));
    $('plaster-status').textContent = models.length ? models.length + ' sản phẩm' : '';
    $('plaster-grid').innerHTML = models.map(({ product, selected }) => card(product, selected, true)).join('');
    $('plaster-empty').hidden = models.some(({ product, selected }) => known(productCode(product, selected)));
    if (hasDesignMedia) {
      const cover = $('plaster-cover');
      cover.onload = () => { cover.hidden = false; };
      cover.src = asset('assets/v2/catalogue/nhom-phao-thach-cao.webp');
    }
  }

  function initDetail() {
    const params = new URLSearchParams(location.search);
    let requested = document.body.dataset.productId || params.get('id') || params.get('code') || params.get('ma') || '';
    if (/^dkled-/i.test(requested)) {
      const renamed = 'vh-catalogue-' + requested.slice(6).toLowerCase();
      if (products.some(p => p.id === renamed)) requested = renamed;
    }
    if (/^dk-/i.test(requested)) {
      const renamed = 'vh-' + requested.slice(3);
      if (products.some(p => p.id === renamed.toLowerCase() || variants(p).some(v => v.id === renamed.toLowerCase() || (known(productCode(p, v)) && compact(productCode(p, v)) === compact(renamed))))) requested = renamed;
    }
    const normalizedRequest = compact(requested);
    const product = products.find(p => p.id === requested)
      || products.find(p => variants(p).some(v => v.id === requested))
      || (normalizedRequest && products.find(p => variants(p).some(v => {
        const code = productCode(p, v);
        return known(code) && compact(code) === normalizedRequest;
      })));
    $('detail-status').hidden = true;
    const content = $('detail-content');
    content.hidden = false;
    if (!product) {
      document.title = 'Không tìm thấy sản phẩm | VH LIGHTING';
      content.innerHTML = '<section class="empty-state"><h1>Không tìm thấy sản phẩm</h1><p>Mã hoặc đường dẫn này chưa có trong thư viện.</p><a class="button" href="./">Tìm sản phẩm khác</a></section>';
      return;
    }
    document.title = product.name + ' | VH LIGHTING';
    document.querySelector('meta[name="description"]').content = 'Xem thông số, ảnh và bản vẽ ' + product.name + ' của VH LIGHTING.';
    $('breadcrumb-name').textContent = known(product.code) ? product.code : product.name;
    const sameGroup = p => p.id !== product.id && inCategory(p, product.subcategory || product.category);
    const relatedCodes = new Set(product.related_codes || []);
    const sameGroupProducts = products.filter(sameGroup);
    const related = [
      ...sameGroupProducts.filter(p => relatedCodes.has(p.code)),
      ...sameGroupProducts.filter(p => !relatedCodes.has(p.code))
    ].slice(0, 4);

    const versionSummary = v => [powerKey(v), productCode(product, v)].filter(known).join(' · ');
    const allVersions = variants(product);
    const summaries = allVersions.map(versionSummary);
    const colored = isColored(product);
    const versionLabel = (v, i) => {
      if (known(v.display_label)) return v.display_label;
      const printedTitle = variantMedia(product, v)?.printedTitle;
      if (printedTitle && allVersions.filter(item => variantMedia(product, item)?.printedTitle === printedTitle).length === 1) return printedTitle;
      const summary = summaries[i];
      if (summary && summaries.indexOf(summary) === summaries.lastIndexOf(summary)) return summary;
      return [printedTitle || summary, v.light_color, voltageKey(v), v.specifications?.material, v.specifications?.led_chip,
        v.specifications?.dimensions, v.specifications?.warranty].filter(known).join(' · ') || 'Phiên bản ' + (i + 1);
    };
    const priced = allVersions.some(v => v.price);
    const samePower = version => allVersions.filter(v => powerKey(v) === powerKey(version));
    // Short labels: add one differing field at a time until versions of the same power can be told apart.
    const optionLabels = group => {
      const text = value => known(value) ? String(value).replace(/\s+/g, ' ').trim() : '';
      const code = v => text(productCode(product, v));
      const spec = key => v => text(v.specifications?.[key]);
      const fields = [spec('dimensions'), v => text(v.light_color), spec('led_chip'),
        v => spec('driver')(v) && 'Nguồn ' + spec('driver')(v), v => text(voltageKey(v)), spec('material'),
        spec('beam_angle'), spec('luminous_efficacy'), spec('ip_rating'), spec('warranty'), code];
      if (group[0].evidence?.sheet === 'TRỤ TƯỜNG') fields.unshift(code);
      let labels = group.map(() => '');
      for (const field of fields) {
        const next = group.map((v, i) => [labels[i], field(v)].filter(Boolean).join(' · '));
        if (new Set(next).size > new Set(labels).size) labels = next;
      }
      return labels.map((label, i) => label || 'Phiên bản ' + (i + 1));
    };
    const options = allVersions.length > 1 && !priced && !colored ? allVersions.map((v, i) =>
      '<option value="' + escape(v.id) + '">' + escape(versionLabel(v, i)) + '</option>').join('') : '';
    content.innerHTML = '<div class="product-detail-grid">'
      + '<header class="detail-heading"><p class="eyebrow" id="detail-group">' + escape(groupLabel(product)) + '</p><h1 id="detail-name">'
      + escape(product.name) + '</h1><div class="code-row"><p class="product-code" id="detail-code"></p>'
      + (priced ? '</div><p class="detail-price" aria-live="polite"><strong id="detail-price"></strong> <small id="price-note">Chưa gồm VAT</small></p>'
        + '<div id="version-options"></div><div class="buy-row"><label for="quantity">Số lượng</label>'
        + '<input id="quantity" type="number" inputmode="numeric" min="1" step="1" value="1">'
        : '<p class="card-price" id="detail-price"></p>' + (colored ? '</div><div id="version-options"></div><div class="buy-row">' : ''))
      + '<button class="button" type="button" id="request-quote"></button></div>'
      + (priced ? '<p class="buy-status" id="buy-status" role="status"></p>' : '')
      + (options ? '<label class="variant-select" for="variant">'
        + (isAluminum(product) ? 'Chọn phiên bản' : 'Chọn công suất / phiên bản')
        + '<select id="variant">' + options + '</select></label>' : '')
      + '<button class="share-button" type="button" data-share><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8"/></svg>Chia sẻ sản phẩm</button>'
      + '</header><section class="product-gallery" aria-label="Album sản phẩm"><h2 class="eyebrow">Ảnh và bản vẽ</h2><div id="gallery"></div></section>'
      + '<div class="detail-info"><div id="technical-summary"></div></div></div>'
      + '<section class="detail-section" id="printed-specs"><h2>Thông số từ catalogue</h2><ul class="source-lines" id="source-lines"></ul></section>'
      + '<section class="detail-section" id="catalogue"><h2>Catalogue</h2>'
      + '<a href="https://zalo.me/0877933362" target="_blank" rel="noopener noreferrer" class="button outline" id="request-catalogue">Xin catalogue qua Zalo ' + arrowIcon + '</a></section>'
      + (related.length ? '<section class="detail-section"><h2>Sản phẩm cùng nhóm</h2><div class="product-grid related-grid">'
          + related.map(p => card(p)).join('') + '</div></section>' : '')
      + (isAluminum(product) ? '<a class="product-back" href="' + escape(categoryUrl('nhom')) + '">' + backIcon + ' Xem tất cả thanh nhôm</a>'
        : '<a class="product-back" href="./">' + backIcon + ' Xem tất cả sản phẩm</a>');

    let selected = allVersions.find(v => v.id === params.get('variant'))
      || allVersions.find(v => v.id === requested)
      || allVersions.find(v => {
        const code = productCode(product, v);
        return normalizedRequest && known(code) && compact(code) === normalizedRequest;
      }) || allVersions[0];
    const codeFor = () => productCode(product, selected);
    const imageDialog = $('image-dialog');
    const quoteDialog = $('quote-dialog');
    let dialogOpener;
    for (const dialog of [imageDialog, quoteDialog]) {
      dialog.querySelector('[data-close]').onclick = () => dialog.close();
      dialog.addEventListener('click', event => {
        const rect = dialog.getBoundingClientRect();
        if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right
          || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
      });
      dialog.addEventListener('close', () => dialogOpener?.focus());
    }

    let galleryCleanup = () => {};
    function renderGallery() {
      galleryCleanup();
      const aluminum = isAluminum(product, selected);
      const media = variantMedia(product, selected);
      const garden = ['den-san-vuon', 'den-ngoai-that'].includes(selected.category || product.category);
      const entriesFor = (paths, label, replacement) => {
        const replaced = replacement?.replaces || (replacement && paths?.[0]);
        const existing = (paths || []).filter(path => ![replacement?.path, replaced, media?.legacyComposite].includes(path));
        const entries = existing.map(path => ({ path }));
        if (replacement?.path) entries.unshift(replacement);
        return entries.map((entry, i) => ({ ...entry, label: label + (entries.length > 1 ? ' ' + (i + 1) : '') }));
      };
      let photos = entriesFor(selected.images, 'Ảnh sản phẩm', media?.photo)
        .map(p => p.path.startsWith('data/product-media/application/') ? { ...p, label: 'Ảnh minh họa ứng dụng' } : p);
      if (garden) {
        const cover = gardenImages[selected.category || product.category]?.[selected.id] || gardenImages[selected.category || product.category]?.[product.id];
        if (cover?.src) photos = [{ path: cover.src.replace(/^\.\.\//, '').split('?')[0], label: 'Ảnh sản phẩm' },
          ...[...(selected.images || []), ...(product.images || [])].filter(path => path.startsWith('data/product-media/application/'))
            .slice(0, 1).map(path => ({ path, label: 'Ảnh minh họa ứng dụng' }))];
      }
      let drawings = entriesFor(selected.technical_drawings, aluminum ? 'Mặt cắt' : 'Bản vẽ kỹ thuật', media?.drawing);
      const code = productCode(product, selected);
      if (aluminum && approvedAluminumDrawings.get(typeof code === 'string' ? code.trim().toUpperCase() : '')?.has(selected.id) && typeof code === 'string' && /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(code.trim())) {
        const drawingPath = 'assets/img/nhom/mat-cat/' + code.trim().toUpperCase() + '.svg';
        if (aluminumDrawingCache.get(drawingPath) === true) {
          drawings = [{ path: drawingPath, label: 'Mặt cắt' }];
        } else if (!aluminumDrawingCache.has(drawingPath)) {
          const selectedAtRequest = selected;
          aluminumDrawingCache.set(drawingPath, false);
          const probe = new Image();
          probe.onload = () => {
            aluminumDrawingCache.set(drawingPath, true);
            if (selected === selectedAtRequest) renderGallery();
          };
          probe.src = asset(drawingPath);
        }
      }
      const galleryEntries = selected.display_image ? [{ path: selected.display_image, label: 'Mặt cắt' }, ...drawings, ...photos] : aluminum ? [...drawings, ...photos] : [...photos, ...drawings];
      const entries = galleryEntries.filter((entry, index) =>
        galleryEntries.findIndex(item => item.path === entry.path) === index);
      if (!entries.length) {
        $('gallery').innerHTML = '<p>Ảnh sản phẩm đang cập nhật.</p>';
        return;
      }
      $('gallery').innerHTML = '<div class="gallery-main">'
        + '<img id="gallery-image" loading="lazy" alt=""><button type="button" id="gallery-zoom" hidden>Phóng ảnh ' + arrowIcon + '</button></div>'
        + '<p class="gallery-caption" id="gallery-caption" role="status"></p>'
        + (entries.length > 1 ? '<div class="gallery-thumbs" role="group" aria-label="Chọn ảnh album">' + entries.map(({ path, label }, i) =>
          '<button type="button" data-image="' + i + '" aria-pressed="false">' + productImage(path, 66, 55)
          + escape(label) + '</button>').join('') + '</div>' : '');
      const image = $('gallery-image');
      const zoom = $('gallery-zoom');
      const preview = image.parentElement;
      const buttons = [...$('gallery').querySelectorAll('[data-image]')];
      let current;
      function updateZoom() {
        if (current.path.endsWith('-pending.svg')) {
          zoom.hidden = true;
          $('gallery-caption').textContent = 'Đang cập nhật ảnh hoặc mặt cắt';
          return;
        }
        const media = responsiveMedia[current.path];
        const allowZoom = current.allowZoom ?? current.zoom;
        const width = current.width || media?.width || image.naturalWidth;
        const height = current.height || media?.height || image.naturalHeight;
        const zoomSource = current.zoomSrc || media?.zoomSrc || current.path.endsWith('.svg');
        const lowResolution = allowZoom === false || (!zoomSource && (Math.max(width, height) < 800 || Math.min(width, height) < 480));
        zoom.hidden = lowResolution && !garden;
        preview.classList.toggle('is-low-resolution', lowResolution);
        $('gallery-caption').textContent = current.label + (lowResolution ? ' · Ảnh nguồn độ phân giải thấp' : '');
      }
      image.onload = () => {
        const { naturalWidth, naturalHeight } = image;
        if (naturalWidth && naturalHeight) {
          image.width = naturalWidth;
          image.height = naturalHeight;
        }
        updateZoom();
      };
      image.onerror = () => {
        zoom.hidden = true;
        $('gallery-caption').textContent = current.label + ' · Chưa tải được ảnh';
      };
      function showImage(i) {
        current = entries[i];
        zoom.hidden = true;
        preview.classList.remove('is-low-resolution');
        image.alt = product.name + ' — ' + current.label;
        const source = imageSource(current.path, current.width || 600, current.height || 450);
        image.width = source.width;
        image.height = source.height;
        if (source.srcset) image.srcset = source.srcset;
        else image.removeAttribute('srcset');
        image.src = source.src;
        $('gallery-caption').textContent = current.label;
        buttons.forEach((b, index) => b.setAttribute('aria-pressed', String(index === i)));
        if (image.complete && image.naturalWidth) updateZoom();
      }
      buttons.forEach((b, i) => { b.onclick = () => showImage(i); });
      zoom.onclick = () => {
        if (zoom.hidden) return;
        const media = responsiveMedia[current.path];
        const zoomPath = current.zoomSrc || media?.zoomSrc;
        const zoomImage = new Image(image.width, image.height);
        zoomImage.id = 'zoom-image';
        zoomImage.alt = image.alt;
        zoomImage.onload = () => {
          zoomImage.width = zoomImage.naturalWidth;
          zoomImage.height = zoomImage.naturalHeight;
        };
        zoomImage.src = zoomPath ? asset(zoomPath) : image.currentSrc;
        $('zoom-image')?.remove();
        imageDialog.append(zoomImage);
        imageDialog.querySelector('.garden-zoom-nav')?.remove();
        if (garden && entries.length > 1) {
          const nav = document.createElement('div');
          nav.className = 'garden-zoom-nav';
          const showZoom = i => {
            const entry = entries[i];
            const source = responsiveMedia[entry.path];
            zoomImage.alt = product.name + ' — ' + entry.label;
            zoomImage.src = asset(entry.zoomSrc || source?.zoomSrc || source?.src || entry.path);
            nav.querySelectorAll('button').forEach((button, index) => button.setAttribute('aria-pressed', String(index === i)));
          };
          entries.forEach((entry, i) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'button outline';
            button.textContent = entry.label;
            button.onclick = () => showZoom(i);
            nav.append(button);
          });
          imageDialog.append(nav);
          showZoom(entries.indexOf(current));
        }
        dialogOpener = zoom;
        imageDialog.showModal();
      };
      image.onclick = () => { if (garden && !zoom.hidden) zoom.click(); };
      showImage(0);
    }

    // Shared links need the static page of this product or colour: chat apps read its photo and name.
    function syncUrl(withVariant) {
      const url = new URL(detailUrl(product, withVariant && !colored ? selected : null));
      if (colored) url.pathname = url.pathname.replace(/[^/]*$/, selected.id + '.html');
      history.replaceState(null, '', url);
    }

    function selectVersion(version) {
      selected = version;
      syncUrl(true);
      renderSelected();
    }

    function renderOptions() {
      if (colored) {
        $('version-options').innerHTML = '<div class="option-row" role="group" aria-label="Màu ánh sáng"><p>Màu ánh sáng</p>'
          + allVersions.map(v => '<button type="button" data-version="' + escape(v.id) + '" aria-pressed="' + (v === selected) + '">'
            + colorDot(v)
            + escape(versionLabel(v)) + '</button>').join('') + '</div>';
        return;
      }
      const row = (title, items) => items.length < 2 ? '' : '<div class="option-row" role="group" aria-label="' + title + '"><p>' + title + '</p>'
        + items.map(([version, label, active]) => '<button type="button" data-version="' + escape(version.id) + '" aria-pressed="' + active + '">'
          + escape(label) + '</button>').join('') + '</div>';
      const group = samePower(selected);
      const labels = optionLabels(group);
      const current = labels[group.indexOf(selected)];
      const powers = allVersions.filter((v, i) => allVersions.findIndex(item => powerKey(item) === powerKey(v)) === i);
      $('version-options').innerHTML = row('Công suất', powers.map(v => {
        // Keep the chosen colour/size when the new power also has it.
        const target = samePower(v);
        const same = target.includes(selected) ? selected : target[optionLabels(target).indexOf(current)] || target[0];
        return [same, known(powerKey(v)) ? powerKey(v) : 'Khác', target.includes(selected)];
      })) + row('Phiên bản', group.map((v, i) => [v, labels[i], labels[i] === current])
        .filter(([, label], i) => labels.indexOf(label) === i));
    }

    function renderSelected() {
      const code = codeFor();
      const aluminum = isAluminum(product, selected);
      $('detail-group').textContent = groupLabel(product, selected) || '';
      $('breadcrumb-name').textContent = known(code) ? code : product.name;
      $('detail-code').textContent = known(code) ? 'Mã sản phẩm: ' + code : 'Mã sản phẩm đang cập nhật';
      $('detail-price').textContent = priceText(selected);
      if (priced) {
        $('price-note').hidden = !selected.price;
        $('buy-status').textContent = '';
      }
      if (priced || colored) renderOptions();
      $('request-quote').textContent = selected.price ? 'Đặt mua qua Zalo ' : known(code) ? 'Hỏi giá qua Zalo ' : 'Hỏi mẫu qua Zalo ';
      $('request-quote').insertAdjacentHTML('beforeend', arrowIcon);
      $('quote-title').textContent = selected.price ? 'Đặt mua sản phẩm' : known(code) ? 'Nhận báo giá sản phẩm' : 'Hỏi mẫu sản phẩm';
      const specs = selected.specifications || {};
      const rows = specRows(product, selected).filter(([, value]) => known(value));
      $('technical-summary').innerHTML = rows.length
        ? '<div class="spec-scroll" tabindex="0" role="region" aria-label="Bảng thông số kỹ thuật">'
          + '<table class="spec-table"><caption class="eyebrow">' + (aluminum ? 'Kích thước mặt cắt' : 'Thông số kỹ thuật')
          + '</caption><tbody>' + rows.map(([label, value]) => '<tr><th scope="row">' + label + '</th><td>'
            + escape(value) + '</td></tr>').join('') + '</tbody></table></div>'
        : '<p class="filter-note">Thông số đang cập nhật.</p>';
      const lines = readableSourceLines(specs.source_lines || []);
      $('printed-specs').hidden = !lines.length;
      $('source-lines').innerHTML = lines.map(line => '<li>' + escape(line) + '</li>').join('');
      const subject = ['Xin catalogue VH LIGHTING:', product.name, known(code) ? 'Mã sản phẩm: ' + code : '',
        allVersions.length > 1 ? versionLabel(selected, allVersions.indexOf(selected)) : ''].filter(Boolean).join('\n');
      $('request-catalogue').href = 'https://zalo.me/0877933362?text=' + encodeURIComponent(subject);
      renderGallery();
    }

    if ($('variant')) {
      $('variant').value = selected.id;
      $('variant').onchange = () => {
        selectVersion(product.variants.find(v => v.id === $('variant').value));
      };
    }
    if (priced || colored) $('version-options').onclick = event => {
      const id = event.target.closest('button')?.dataset.version;
      if (!id) return;
      const title = event.target.closest('.option-row').getAttribute('aria-label');
      selectVersion(allVersions.find(v => v.id === id));
      $('version-options').querySelector('[aria-label="' + title + '"] [aria-pressed="true"]')?.focus();
    };
    $('request-quote').onclick = () => {
      const code = codeFor();
      if (priced && !$('quantity').reportValidity()) return;
      const quantity = priced ? $('quantity').value || '1' : '';
      const chosen = $('version-options') ? [...$('version-options').querySelectorAll('[aria-pressed="true"]')].map(button => button.textContent.trim())
        : allVersions.length > 1 ? [versionLabel(selected, allVersions.indexOf(selected))] : [];
      const power = known(powerKey(selected)) ? powerKey(selected) : '';
      const details = [known(code) && 'Mã: ' + code, ...chosen.filter(label => label !== code && label !== power), power.replace(/ (?=W)/, '')];
      const message = ['Tôi quan tâm đến mẫu này, bên bạn còn không?', readableName(product.name), details.filter(Boolean).join(', '),
        selected.price && 'Giá: ' + priceText(selected) + '/cái (chưa VAT)', quantity > 1 && 'Số lượng: ' + quantity,
        location.origin + location.pathname.replace(/\.html$/, '') + location.search].filter(Boolean).join('\n');
      $('quote-message').value = message;
      $('quote-zalo').href = 'https://zalo.me/0877933362?text=' + encodeURIComponent(message);
      $('copy-status').textContent = '';
      dialogOpener = $('request-quote');
      if (!priced) return quoteDialog.showModal();
      // Copy before opening Zalo: the tab loses focus afterwards. The dialog is the manual fallback.
      const copied = navigator.clipboard ? navigator.clipboard.writeText(message) : Promise.reject();
      copied.then(() => { $('buy-status').textContent = 'Đã sao chép đơn. Dán vào khung chat Zalo rồi bấm gửi.'; },
        () => quoteDialog.showModal());
      window.open($('quote-zalo').href, '_blank', 'noopener,noreferrer');
    };
    $('copy-quote').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('quote-message').value);
        $('copy-status').textContent = 'Đã sao chép. Mở Zalo và dán nội dung để gửi.';
      } catch {
        $('quote-message').focus();
        $('quote-message').select();
        $('copy-status').textContent = 'Chọn và sao chép nội dung bằng thao tác trên thiết bị của bạn.';
      }
    };
    if (params.size || !document.body.dataset.productId) syncUrl(params.has('variant') || selected !== allVersions[0]);
    renderSelected();
  }


  async function load() {
    const listing = document.body.dataset.page === 'listing';
    const plaster = document.body.dataset.page === 'plaster';
    if ($('load-error')) $('load-error').hidden = true;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    const json = async path => {
      const response = await fetch(asset('data/' + path + '.json'), { signal: abort.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    };
    try {
      const [catalogue, categoryData, redirects, media, featured, designFiles, sourceData, garden] = await Promise.all([
        json('products'), json('categories'),
        listing ? json('category-redirects') : {}, json('product-media-responsive').catch(() => ({})),
        listing ? json('best-sellers').catch(() => null) : null,
        json('product-media/v2/index').catch(() => null),
        listing || plaster ? json('catalogue-sources') : { documents: [] },
        !listing && !plaster ? json('garden-category-images').catch(() => ({})) : {}
      ]);
      responsiveMedia = media || {};
      gardenImages = garden || {};
      bestSellers = Array.isArray(featured?.groups) ? featured.groups.filter(group =>
        group?.title && typeof group.category === 'string' && Array.isArray(group.productIds)) : [];
      categories = categoryData;
      for (const [slug, name] of [...priorityGroups.slice(1), ...aluminumLinks]) {
        if (!categories.some(c => c.slug === slug)) categories.push({ slug, name });
      }
      categoryRedirects = redirects;
      const categoryOrder = new Map(categories.map((c, i) => [c.slug, i]));
      const documentOrder = new Map(sourceData.documents.map((source, i) => [source.id, i]));
      const sheetOrder = new Map(sourceData.documents.flatMap(source => Object.keys(source.sheets || {})).map((sheet, i) => [sheet, i]));
      for (const product of catalogue.products) if (product.category === 'den-san-vuon')
        for (const item of [product, ...product.variants]) item.voltage_label = ProductSearch.gardenVoltage(item.voltage_label);
      products = [...catalogue.products, ...(catalogue.uncoded_products || [])]
        .sort((a, b) => (categoryOrder.get(a.category) ?? Infinity) - (categoryOrder.get(b.category) ?? Infinity)
          || ((a.catalogue_order ?? Number.MAX_SAFE_INTEGER) - (b.catalogue_order ?? Number.MAX_SAFE_INTEGER))
          || (documentOrder.get(a.evidence?.document_id) ?? Infinity) - (documentOrder.get(b.evidence?.document_id) ?? Infinity)
          || String(a.evidence?.document_id || 'z').localeCompare(String(b.evidence?.document_id || 'z'))
          || (sheetOrder.get(a.evidence?.sheet) ?? 0) - (sheetOrder.get(b.evidence?.sheet) ?? 0)
          || (a.evidence?.page || 0) - (b.evidence?.page || 0)
          || (a.evidence?.row || 0) - (b.evidence?.row || 0)
          || (Array.isArray(a.evidence?.region) ? a.evidence.region[1] : 0) - (Array.isArray(b.evidence?.region) ? b.evidence.region[1] : 0)
          || (Array.isArray(a.evidence?.region) ? a.evidence.region[0] : 0) - (Array.isArray(b.evidence?.region) ? b.evidence.region[0] : 0));
      categoryNames = new Map(categories.map(c => [c.slug, c.name]));
      for (const [slug, name] of priorityGroups) categoryNames.set(slug, name);
      const manifests = new Set(['509-vh.json', ...(Array.isArray(designFiles) ? designFiles : [])]);
      const records = await Promise.all([...manifests].filter(file => /^[a-z\d-]+\.json$/.test(file))
        .map(file => json('product-media/v2/' + file.slice(0, -5)).catch(() => null)));
      productMedia.clear();
      for (const record of records) {
        if (!record?.productId || !Array.isArray(record.variants)) continue;
        productMedia.set(record.productId, new Map(record.variants.map(item => [item.variantId, item])));
      }
      initCatalogueMenu();
      if (listing) initListing();
      else if (plaster) initPlaster(Array.isArray(designFiles) && designFiles.length > 0);
      else initDetail();
    } catch {
      if ($('load-error')) $('load-error').hidden = false;
      if ($('product-grid')) $('product-grid').classList.remove('is-loading');
      if ($('result-count')) $('result-count').textContent = 'Dữ liệu chưa tải được.';
      if ($('plaster-status')) $('plaster-status').textContent = '';
      if ($('detail-status')) $('detail-status').hidden = true;
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }
  if (document.body.dataset.page === 'listing') {
    const search = $('search');
    if (!search.value) search.value = new URL(location.href).searchParams.get('q') || '';
    $('product-search').onsubmit = event => event.preventDefault();
  }
  if ($('retry-load')) $('retry-load').onclick = load;
  load();
})();
