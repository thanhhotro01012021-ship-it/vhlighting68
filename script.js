const header = document.querySelector(".site-header");
const menuToggle = document.querySelector(".menu-toggle");
const menu = document.querySelector(".site-nav");
const mega = document.querySelector(".mega");
const mobile = matchMedia("(max-width: 1040px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function setMenuOpen(open) {
  menu.classList.toggle("is-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  if (!open) mega.open = false;
}

header.classList.add("nav-enhanced");
menuToggle.hidden = false;
menuToggle.addEventListener("click", () => setMenuOpen(!menu.classList.contains("is-open")));
mobile.addEventListener("change", () => setMenuOpen(false));

menu.addEventListener("click", (event) => {
  const link = event.target.closest("a[href^='#']");
  if (!link || (!mobile.matches && !mega.open)) return;

  setMenuOpen(false);
  const destination = document.getElementById(link.hash.slice(1));
  if (destination) {
    destination.setAttribute("tabindex", "-1");
    destination.focus({ preventScroll: true });
  }
});

document.addEventListener("click", (event) => {
  if (!header.contains(event.target)) setMenuOpen(false);
  else if (!mega.contains(event.target)) mega.open = false;
});

document.addEventListener("focusin", (event) => {
  if (!header.contains(event.target)) setMenuOpen(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;

  if (mega.open) {
    mega.open = false;
    mega.querySelector("summary").focus();
  } else if (menu.classList.contains("is-open")) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});

function markScrolled() {
  header.classList.toggle("scrolled", scrollY > 30);
}

window.addEventListener("scroll", markScrolled, { passive: true });
markScrolled();

const hero = document.querySelector(".hero");
const heroImages = hero.querySelector(".heroimage");
const slideControls = hero.querySelector(".slides");
const counter = document.getElementById("hero-counter");
const rotationButton = document.getElementById("hero-rotation");
const detailControls = hero.querySelector(".hero-details");
const heroStatus = hero.querySelector(".hero-status");
const heroTitle = document.getElementById("hero-title");
const heroCaption = document.getElementById("hero-caption");
const heroCTA = document.getElementById("hero-cta");

let slides = [];
let currentIndex = -1;
let requestedIndex = -1;
let selectedDetail = null;
let rotating = !reducedMotion.matches;
let timer;
let preloadTimer;
let nextPicture;
let request = 0;
let automaticPending = false;
let pointerOver = false;
let heroVisible = false;
const rotationDelay = 6500;
const preloadLead = 800;
const heroDesktopSizes = "(min-width: 1440px) 949px, calc((100vw - clamp(40px, 6vw, 88px)) * .702)";

function slideTarget({ targetGroup: group, targetHref }) {
  if (typeof targetHref === "string" && /^\/(?:san-pham\/\?category=[a-z\d,-]+|(?:san-pham|giai-phap)\/[a-z\d-]+\.html)$/.test(targetHref)) {
    return targetHref;
  }
  if (typeof group !== "string") return "";
  if (/^\/?giai-phap\/[a-z\d-]+\.html$/.test(group)) return "/" + group.replace(/^\//, "");
  if (/^[a-z\d-]+(?:,[a-z\d-]+)*$/.test(group)) return "/san-pham/?category=" + group;
  return "";
}

function isHeroImage(path) {
  return typeof path === "string"
    && /^(?:\.\/|\/)?(?:assets|img|data)\/[\w./-]+\.(jpe?g|png|webp|avif)(?:\?v=[\w.-]+)?$/i.test(path)
    && !path.split("/").includes("..");
}

function hasHeroImages(scene) {
  return isHeroImage(scene.desktop) && (scene.mobile == null || isHeroImage(scene.mobile))
    && ["desktop", "mobile"].every(layout => scene[layout + "Compact"] == null
      || (isHeroImage(scene[layout + "Compact"]) && Number.isInteger(scene[layout + "Width"])));
}

function readHeroSlides(list) {
  const hasText = value => typeof value === "string" && Boolean(value.trim());
  if (!Array.isArray(list) || list.length !== 6) return [];
  const valid = list.every(slide => slide
    && [slide.id, slide.alt, slide.sceneName, slide.slogan, slide.description, slide.productName, slide.ctaLabel].every(hasText)
    && hasHeroImages(slide) && isHeroImage(slide.mobile) && slideTarget(slide)
    && Array.isArray(slide.details) && slide.details.length > 0
    && slide.details.every(detail => detail && hasText(detail.label) && hasText(detail.alt)
      && isHeroImage(detail.image) && hasHeroImages(detail)));
  return valid && new Set(list.map(slide => slide.id)).size === list.length ? list : [];
}

function heroSrcset(scene, layout, compactWidth) {
  const compact = scene[layout + "Compact"];
  return compact ? `${compact} ${compactWidth}w, ${scene[layout]} ${scene[layout + "Width"]}w` : scene[layout];
}

async function loadHeroPicture(scene, priority = "auto") {
  const picture = document.createElement("picture");
  const image = new Image();
  image.alt = scene.sceneAlt || scene.alt;
  image.fetchPriority = priority;
  image.decoding = "async";
  let source;
  if (scene.mobile && scene.mobile !== scene.desktop) {
    source = document.createElement("source");
    source.media = "(max-width: 760px)";
    source.sizes = "100vw";
    source.srcset = heroSrcset(scene, "mobile", 480);
    picture.append(source);
  }
  picture.append(image);
  if (scene.desktopCompact) {
    image.sizes = heroDesktopSizes;
    image.srcset = heroSrcset(scene, "desktop", 960);
  }
  image.src = scene.desktop;
  try {
    await image.decode();
  } catch (error) {
    if (!source) throw error;
    source.remove();
    await image.decode();
  }
  image.addEventListener("error", () => source?.remove(), { once: true });
  return picture;
}

function displayHeroPicture(picture) {
  const previous = heroImages.lastElementChild;
  if (reducedMotion.matches || !previous) {
    heroImages.replaceChildren(picture);
    return;
  }
  heroImages.replaceChildren(previous, picture);
  previous.setAttribute("aria-hidden", "true");
  const fade = picture.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
  fade.finished.then(() => previous.remove(), () => previous.remove());
}

function canRotate() {
  return rotating && currentIndex >= 0 && heroVisible && !pointerOver && !document.hidden && !reducedMotion.matches;
}

function scheduleRotation() {
  clearTimeout(timer);
  clearTimeout(preloadTimer);
  nextPicture = null;
  rotationButton.hidden = reducedMotion.matches;
  rotationButton.textContent = rotating ? "Ⅱ" : "▶";
  rotationButton.setAttribute("aria-label", rotating ? "Tạm dừng tự chạy" : "Phát tự động");
  if (!canRotate()) return;
  const next = (currentIndex + 1) % slides.length;
  preloadTimer = setTimeout(() => {
    if (canRotate()) nextPicture = { index: next, promise: loadHeroPicture(slides[next], "low").catch(() => null) };
  }, rotationDelay - preloadLead);
  timer = setTimeout(() => {
    if (canRotate()) showSlide(next, true);
  }, rotationDelay);
}

function cancelAutomaticSlide() {
  if (automaticPending) {
    request += 1;
    automaticPending = false;
    requestedIndex = currentIndex;
  }
}

function pauseRotation() {
  rotating = false;
  cancelAutomaticSlide();
  scheduleRotation();
}

function heroDetailNote(detail, showGroup = true) {
  return [showGroup && detail.groupName, detail.productCode || detail.light, detail.temporary ? "Ảnh tạm" : ""].filter(Boolean).join(" · ");
}

function renderHeroDetails(details) {
  const sharedGroup = details[0]?.groupName;
  const repeatsGroup = sharedGroup && details.every(detail => detail.groupName === sharedGroup);
  detailControls.replaceChildren(...details.map((detail, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hero-detail";
    button.dataset.detail = index;
    button.setAttribute("aria-pressed", String(selectedDetail === index));
    button.setAttribute("aria-controls", "hero-image");
    const image = new Image();
    image.alt = detail.cardAlt || "";
    image.decoding = "async";
    image.loading = "lazy";
    image.src = detail.image;
    image.addEventListener("error", () => { image.style.visibility = "hidden"; }, { once: true });
    const label = document.createElement("span");
    label.textContent = detail.label;
    const note = heroDetailNote(detail, !repeatsGroup);
    if (note) {
      const small = document.createElement("small");
      small.textContent = note;
      label.append(small);
    }
    if (detail.productId || detail.referencePhoto || detail.productPreview) {
      const preview = document.createElement("picture");
      preview.className = "hero-product-preview" + (detail.referencePhoto ? " hero-reference-photo" : "");
      preview.append(image);
      button.append(preview, label);
    } else {
      button.append(image, label);
    }
    return button;
  }));
  detailControls.scrollLeft = 0;
}

function defaultHeroDetail(slide) {
  const index = slide.details.findIndex(detail => !detail.temporary
    && detail.desktop === slide.desktop && (detail.mobile ?? detail.desktop) === slide.mobile);
  return index < 0 ? null : index;
}

async function showSlide(index, automatic = false) {
  const id = ++request;
  clearTimeout(timer);
  clearTimeout(preloadTimer);
  automaticPending = automatic;
  const next = (index + slides.length) % slides.length;
  requestedIndex = next;
  const slide = slides[next];
  const preloaded = nextPicture?.index === next ? nextPicture.promise : null;
  nextPicture = null;
  let picture;
  try {
    picture = await preloaded || await loadHeroPicture(slide);
  } catch {
    if (id !== request) return;
    heroStatus.textContent = "Không tải được ảnh cảnh này.";
    automaticPending = false;
    requestedIndex = currentIndex;
    pauseRotation();
    return;
  }
  if (id !== request) return;
  automaticPending = false;
  currentIndex = next;
  selectedDetail = defaultHeroDetail(slide);
  displayHeroPicture(picture);
  hero.dataset.slide = slide.id;
  heroTitle.textContent = slide.slogan;
  document.getElementById("hero-scene").textContent = slide.sceneName;
  document.getElementById("hero-description").textContent = slide.description;
  document.getElementById("hero-sample").textContent =
    slide.productName;
  heroCaption.textContent = slide.caption || "";
  heroCaption.hidden = !slide.caption;
  heroCTA.href = slideTarget(slide);
  heroCTA.firstChild.textContent = slide.ctaLabel + " ";
  counter.textContent = (next + 1) + " / " + slides.length;
  renderHeroDetails(slide.details);
  heroStatus.textContent = automatic ? "" : "Cảnh " + counter.textContent + " · " + slide.slogan;
  scheduleRotation();
}

function showAdjacentSlide(direction) {
  pauseRotation();
  showSlide(requestedIndex + direction);
}

slideControls.addEventListener("click", event => {
  const direction = event.target.closest("button[data-direction]");
  if (direction) showAdjacentSlide(Number(direction.dataset.direction));
});

slideControls.addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  showAdjacentSlide(event.key === "ArrowLeft" ? -1 : 1);
});

rotationButton.addEventListener("click", () => {
  if (rotating) {
    pauseRotation();
  } else {
    rotating = true;
    scheduleRotation();
  }
});

detailControls.addEventListener("click", async event => {
  const button = event.target.closest("button[data-detail]");
  if (!button) return;
  pauseRotation();
  const slide = slides[currentIndex];
  const index = Number(button.dataset.detail);
  const id = ++request;
  requestedIndex = currentIndex;
  if (selectedDetail === index) return;
  const detail = slide.details[index];
  let picture;
  try {
    picture = await loadHeroPicture(detail);
  } catch {
    if (id === request) heroStatus.textContent = "Không tải được " + detail.label + ".";
    return;
  }
  if (id !== request) return;
  selectedDetail = index;
  for (const control of detailControls.querySelectorAll("button")) {
    control.setAttribute("aria-pressed", String(control === button));
  }
  displayHeroPicture(picture);
  heroCTA.href = slideTarget(detail) || slideTarget(slide);
  const caption = detail.sceneCaption ?? [detail.label, heroDetailNote(detail)].filter(Boolean).join(" · ");
  heroCaption.textContent = caption;
  heroCaption.hidden = !caption;
  heroStatus.textContent = "Đang xem " + detail.label;
});

hero.addEventListener("focusin", event => {
  if (event.target !== rotationButton) pauseRotation();
});
detailControls.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch") pauseRotation();
});
hero.addEventListener("pointerenter", event => {
  if (event.pointerType !== "mouse") return;
  pointerOver = true;
  cancelAutomaticSlide();
  scheduleRotation();
});
hero.addEventListener("pointerleave", () => {
  pointerOver = false;
  scheduleRotation();
});
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    pauseRotation();
    heroImages.getAnimations({ subtree: true }).forEach(fade => fade.finish());
  } else {
    scheduleRotation();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelAutomaticSlide();
  scheduleRotation();
});
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  if (!heroVisible) cancelAutomaticSlide();
  scheduleRotation();
}).observe(hero);

async function initHero() {
  try {
    const response = await fetch("data/hero-slides.json?v=20261209-image-alt", { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return;
    slides = readHeroSlides(await response.json());
    if (!slides.length) return;
    if (hero.dataset.slide === slides[0].id) {
      currentIndex = requestedIndex = 0;
      selectedDetail = defaultHeroDetail(slides[0]);
    } else {
      await showSlide(0);
      if (currentIndex < 0) return;
    }
    slideControls.inert = false;
    detailControls.inert = false;
    scheduleRotation();
  } catch {
    // The HTML scene remains available if the manifest cannot be loaded.
  }
}

initHero();

document.querySelectorAll("img:not(.heroimage img, .hero-detail img)").forEach(image => {
  const handleImageError = () => {
    const fallback = image.dataset.fallback;
    if (fallback) {
      delete image.dataset.fallback;
      image.src = fallback;
    } else {
      if (image.closest(".priority")) image.hidden = true;
      else image.parentElement.hidden = true;
    }
  };
  image.addEventListener("error", handleImageError);
  if (image.complete && !image.naturalWidth) handleImageError();
});

const quoteForm = document.querySelector(".quote-form");
const quoteNeed = document.getElementById("need");
const quoteStatus = document.getElementById("quote-status");
const quoteName = document.getElementById("name");
const quotePhone = document.getElementById("phone");
const quoteNote = document.getElementById("note");

quoteForm.querySelector("fieldset").disabled = false;
quoteForm.classList.add("is-enabled");

document.querySelectorAll("[data-need]").forEach((link) => {
  link.addEventListener("click", (event) => {
    quoteNeed.value = link.dataset.need;
    event.preventDefault();
    quoteName.focus();
  });
});

[quoteName, quotePhone].forEach((field) => {
  field.addEventListener("input", () => field.setCustomValidity(""));
});

quoteForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = quoteName.value.trim();
  const phone = quotePhone.value.trim();
  quoteName.setCustomValidity(name ? "" : "Vui lòng nhập tên của bạn.");
  quotePhone.setCustomValidity(phone ? "" : "Vui lòng nhập số điện thoại.");
  if (!quoteForm.reportValidity()) return;

  const message = [
    "Xin chào VH LIGHTING, tôi cần hỗ trợ:",
    `- Nhu cầu: ${quoteNeed.value}`,
    `- Tên: ${name}`,
    `- SĐT: ${phone}`,
  ];
  const note = quoteNote.value.trim();
  if (note) message.push(`- Ghi chú: ${note}`);

  const text = message.join("\n");
  document.getElementById("quote-message").value = text;
  document.getElementById("quote-preview").hidden = false;
  let copy;
  try {
    copy = navigator.clipboard?.writeText(text).then(() => true, () => false);
  } catch {
    copy = false;
  }
  window.open(`https://zalo.me/0877933362?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  quoteStatus.textContent = await copy
    ? "Đã sao chép nội dung. Nếu Zalo chưa điền sẵn, hãy dán vào cuộc trò chuyện rồi gửi."
    : "Sao chép nội dung bên dưới và dán vào Zalo để gửi yêu cầu. Nếu Zalo chưa mở, dùng nút Chat Zalo.";
});

const homeProductQuery = document.getElementById('home-product-query');
if (homeProductQuery) homeProductQuery.placeholder = 'VD: ray nam châm, VH-CV-01';
