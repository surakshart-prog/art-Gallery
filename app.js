const page = document.querySelector("#main")?.dataset.page;
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
})[character]);
let content;
let mapLink;
let currency;
const cartKey = "dailo-art-cart";
let toastTimer;
let activeFilter = "All";
let homeData;

async function submitInquiry(payload) {
  const response = await fetch(siteUrl("api/inquiries"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Inquiry could not be sent (${response.status}).`);
  return result;
}

function siteUrl(path) {
  const base = document.querySelector("base")?.href || document.baseURI;
  return new URL(path.replace(/^\/+/, ""), base);
}

function socialLinksMarkup() {
  const platforms = [
    ["facebook", "Facebook"],
    ["instagram", "Instagram"],
    ["tiktok", "TikTok"],
    ["youtube", "YouTube"]
  ];
  const links = platforms.map(([key, label]) => {
    let url;
    try {
      url = new URL(content.site.socialLinks?.[key] || "");
    } catch {
      return "";
    }
    if (url.protocol !== "https:") return "";
    return `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${label}<span aria-hidden="true"> ↗</span></a>`;
  }).filter(Boolean);
  return links.length
    ? `<div class="footer-social"><p class="footer-heading">Follow us</p><div class="footer-social-links">${links.join("")}</div></div>`
    : "";
}

function setFormFeedback(feedback, state, message) {
  feedback.classList.remove("is-pending", "is-success", "is-error");
  feedback.classList.add(`is-${state}`);
  feedback.textContent = message;
}

async function copyShareLink(type, url) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(url);
      showToast(`${type === "artwork" ? "Artwork" : "Exhibition"} link copied. Share it anywhere.`);
      return;
    } catch (error) {
      console.error(`Could not copy the ${type} link.`, error);
    }
  }
  window.prompt(`Copy this ${type} link to share:`, url);
}

async function shareContent(type, id) {
  const item = type === "artwork"
    ? content.artworks.find((artwork) => artwork.id === id)
    : type === "exhibition"
      ? content.exhibitions.find((exhibition) => exhibition.id === id)
      : null;
  if (!item) return;
  const title = item.title;
  const text = type === "artwork" ? `${item.title} by ${item.artist}. ${item.description}` : `${item.title}. ${item.description}`;
  const pageName = type === "artwork" ? "collection.html" : "exhibitions.html";
  const shareUrl = siteUrl(`${pageName}?${new URLSearchParams({ [type]: item.id })}`).href;
  const shareData = { title, text, url: shareUrl };
  if (typeof navigator.share === "function") {
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error(`Could not open the share menu for this ${type}.`, error);
      await copyShareLink(type, shareUrl);
    }
    return;
  }
  await copyShareLink(type, shareUrl);
}

function readCart() {
  const saved = window.localStorage.getItem(cartKey);
  if (!saved) return new Map();
  try {
    const entries = JSON.parse(saved);
    if (!Array.isArray(entries)) throw new TypeError("Saved cart is not a list.");
    return new Map(entries.filter(([id, quantity]) =>
      content.products.some((product) => product.id === id) &&
      Number.isInteger(quantity) && quantity > 0
    ));
  } catch (error) {
    console.error("Could not read the saved shopping bag.", error);
    return new Map();
  }
}

const cart = readCart();

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
}

function openInquiryDrawer() {
  const drawer = document.querySelector("#inquiry-drawer");
  const trigger = document.querySelector("#inquiry-tab");
  if (!drawer.open) {
    trigger.focus({ preventScroll: true });
    drawer.showModal();
  }
  trigger.setAttribute("aria-expanded", "true");
  window.requestAnimationFrame(() => {
    drawer.classList.add("is-open");
    document.querySelector("#contact-name").focus({ preventScroll: true });
  });
}

function persistCart() {
  try {
    window.localStorage.setItem(cartKey, JSON.stringify([...cart.entries()]));
  } catch (error) {
    console.error("Could not save the shopping bag in this browser.", error);
    showToast("Your bag is available on this page but could not be saved.");
  }
}

function renderShell() {
  const navigation = [
    ["Home", "index.html", "home"],
    ["Collection", "collection.html", "collection"],
    ["Artists", "artists.html", "artists"],
    ["Exhibitions", "exhibitions.html", "exhibitions"],
    ["Shop", "shop.html", "shop"],
    ["Visit", "visit.html", "visit"]
  ];
  const currentFile = window.location.pathname.split("/").pop() || "index.html";
  const currentPage = currentFile === "index.html" ? "home" : currentFile.replace(".html", "");

  const wordmark = escapeHtml(content.site.name.toUpperCase()).replace(" ", "<br>");
  document.querySelector("#site-topline").innerHTML = `
    <div class="site-topline"><span>${escapeHtml(content.site.location.toUpperCase())} <i aria-hidden="true">·</i> <time id="kathmandu-time">Nepal time</time></span><span>${escapeHtml(content.site.tagline.toUpperCase())}</span></div>`;
  document.querySelector("#site-header").innerHTML = `
    <header class="site-header" id="top">
      <a class="wordmark" href="index.html" aria-label="${escapeHtml(content.site.name)} home"><span class="wordmark-mark" aria-hidden="true">${escapeHtml(content.site.name.slice(0, 1).toUpperCase())}</span><span>${wordmark}</span></a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open navigation"><span></span><span></span></button>
      <nav class="primary-nav" id="primary-nav" aria-label="Main navigation">
        ${navigation.map(([label, href, id]) => `<a href="${href}"${id === currentPage ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
      </nav>
      <button class="bag-button" type="button" data-open-cart aria-label="Open shopping bag"><span>Bag</span><span class="bag-count" aria-live="polite">0</span></button>
    </header>`;
  document.querySelector("#site-footer").innerHTML = `
    <footer class="site-footer">
      <div class="footer-main">
        <div class="footer-brand"><a class="wordmark wordmark-footer" href="index.html" aria-label="${escapeHtml(content.site.name)} home"><span class="wordmark-mark" aria-hidden="true">${escapeHtml(content.site.name.slice(0, 1).toUpperCase())}</span><span>${wordmark}</span></a><p>${escapeHtml(content.site.tagline)}</p></div>
        <nav class="footer-navigation" aria-label="Footer navigation"><p class="footer-heading">Explore</p><div class="footer-links">${navigation.slice(1).map(([label, href]) => `<a href="${href}">${label}</a>`).join("")}</div></nav>
        <div class="footer-location"><p class="footer-heading">Visit the gallery</p><address>${escapeHtml(content.site.location)}</address><a href="mailto:${escapeHtml(content.site.contactEmail)}">${escapeHtml(content.site.contactEmail)}</a><a href="${mapLink}" target="_blank" rel="noopener noreferrer">Directions <span aria-hidden="true">↗</span></a>${socialLinksMarkup()}</div>
      </div>
      <div class="footer-bottom"><small>© ${new Date().getFullYear()} ${escapeHtml(content.site.name)}. All rights reserved.</small><span>${escapeHtml(content.site.location)}</span></div>
    </footer>`;
  document.querySelector("#site-overlays").innerHTML = `
    <dialog class="site-dialog" id="detail-dialog" aria-labelledby="detail-title"><button class="dialog-close" type="button" data-close-dialog aria-label="Close details">×</button><div class="detail-content" id="detail-content"></div></dialog>
    <button class="inquiry-tab" id="inquiry-tab" type="button" aria-controls="inquiry-drawer" aria-expanded="false"><span aria-hidden="true">✉</span>ARTWORK INQUIRIES</button>
    <dialog class="site-dialog inquiry-drawer" id="inquiry-drawer" aria-labelledby="contact-title">
      <button class="dialog-close" type="button" data-close-dialog aria-label="Close artwork inquiry form">×</button>
      <div class="inquiry-drawer-content">
        <p class="eyebrow">ARTWORK INQUIRIES</p><h2 id="contact-title">Let’s talk about art.</h2><p class="inquiry-intro">Ask us about an artwork, the gallery, or anything else. We’ll reply by email.</p>
        <form id="contact-form"><input id="contact-type" type="hidden" value="contact"><input id="contact-subject" type="hidden" value="Website inquiry">
          <div class="contact-field"><label for="contact-name">Your name</label><input id="contact-name" name="name" type="text" autocomplete="name" required></div>
          <div class="contact-field"><label for="contact-email">Email address</label><input id="contact-email" name="email" type="email" autocomplete="email" required></div>
          <div class="contact-field contact-message-field"><label for="contact-message">Your message</label><textarea id="contact-message" name="message" rows="5" required></textarea></div>
          <div class="contact-submit"><button class="button button-contact button-full" type="submit">Send inquiry <span aria-hidden="true">↗</span></button><p class="form-feedback" id="contact-feedback" aria-live="polite"></p></div>
        </form>
      </div>
    </dialog>
    <dialog class="site-dialog cart-dialog" id="cart-dialog" aria-labelledby="cart-title"><button class="dialog-close" type="button" data-close-dialog aria-label="Close shopping bag">×</button><div class="cart-content"><p class="eyebrow">Take something lovely home</p><h2 id="cart-title">Your bag <span class="heading-period">.</span></h2><div id="cart-items"></div><div class="cart-total" id="cart-total"></div><form class="cart-checkout-form" id="checkout-form"><label for="checkout-name">Your name</label><input id="checkout-name" name="name" type="text" autocomplete="name" required><label for="checkout-email">Email address</label><input id="checkout-email" name="email" type="email" autocomplete="email" required><button class="button button-dark button-full" id="checkout-button" type="submit">Send order request <span aria-hidden="true">→</span></button><p class="form-feedback" id="checkout-feedback" aria-live="polite"></p></form><p class="cart-note" id="cart-note">The gallery will reply to arrange payment and collection or delivery.</p></div></dialog>`;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kathmandu", hour: "numeric", minute: "2-digit", hour12: true
  });
  const clock = document.querySelector("#kathmandu-time");
  const updateClock = () => {
    const now = new Date();
    clock.textContent = `${formatter.format(now)} NST`;
    clock.dateTime = now.toISOString();
  };
  updateClock();
  window.setInterval(updateClock, 60_000);

  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector("#primary-nav");
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!expanded));
    toggle.setAttribute("aria-label", expanded ? "Open navigation" : "Close navigation");
    nav.classList.toggle("is-open", !expanded);
  });
  nav.addEventListener("click", (event) => {
    if (!event.target.closest("a")) return;
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open navigation");
  });
}

function artworkCard(artwork) {
  return `<article class="artwork-card">
    <button class="artwork-open" type="button" data-artwork-id="${escapeHtml(artwork.id)}" aria-label="View ${escapeHtml(artwork.title)} by ${escapeHtml(artwork.artist)}">
      <div class="artwork-image-wrap"><img class="artwork-image" src="${escapeHtml(artwork.image)}" alt="${escapeHtml(artwork.alt)}" loading="lazy"><span class="artwork-type">${escapeHtml(artwork.medium)}</span></div>
      <div class="artwork-info"><div><h3>${escapeHtml(artwork.title)}</h3><p>${escapeHtml(artwork.artist)}</p></div><span class="artwork-year">${escapeHtml(artwork.year)}</span></div>
    </button>
    <button class="artwork-inquiry" type="button" data-inquire-artwork="${escapeHtml(artwork.id)}">Inquire about this work <span aria-hidden="true">→</span></button>
  </article>`;
}

function renderArtworkCards(target, items) {
  target.innerHTML = items.map(artworkCard).join("");
}

function artistCard(artist, fullProfile) {
  return `<article class="${fullProfile ? "artist-profile-card" : "artist-card"}">
    <img class="artist-portrait" src="${escapeHtml(artist.image)}" alt="Portrait of ${escapeHtml(artist.name)}" loading="lazy">
    <div><h3>${escapeHtml(artist.name)}</h3><p>${escapeHtml(artist.medium)} · ${escapeHtml(artist.location)}</p>${fullProfile ? `<p class="artist-bio">${escapeHtml(artist.bio)}</p>` : ""}<button type="button" data-artist-id="${escapeHtml(artist.id)}">Meet the artist <span aria-hidden="true">→</span></button></div>
  </article>`;
}

function renderArtistCards(target, items, fullProfile = false) {
  target.innerHTML = items.map((artist) => artistCard(artist, fullProfile)).join("");
}

function productCard(product) {
  return `<article class="shop-card">
    <div class="shop-image-wrap"><button class="shop-image-button" type="button" data-product-image="${escapeHtml(product.id)}" aria-label="View a larger photo of ${escapeHtml(product.name)}"><img class="shop-image" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.alt)}" loading="lazy"><span class="shop-image-hint">View photo <span aria-hidden="true">↗</span></span></button></div>
    <div class="shop-info"><div><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.detail)}</p></div><span class="shop-price">${currency.format(product.price)}</span></div>
    <button class="add-to-bag" type="button" data-add-product="${escapeHtml(product.id)}">Add to bag <span aria-hidden="true">＋</span></button>
  </article>`;
}

function renderProductCards(target, items) {
  target.innerHTML = items.map(productCard).join("");
}

function exhibitionCard(exhibition) {
  return `<article class="exhibition-card" data-exhibition-id="${escapeHtml(exhibition.id)}">
    <div class="exhibition-image-wrap"><img src="${escapeHtml(exhibition.image)}" alt="${escapeHtml(exhibition.alt)}" loading="lazy"><span class="image-label">${escapeHtml(exhibition.date)}</span></div>
    <div class="exhibition-copy"><p class="eyebrow">${escapeHtml(exhibition.venue)}</p><h2>${escapeHtml(exhibition.title)}</h2><p>${escapeHtml(exhibition.description)}</p><div class="exhibition-actions"><a class="text-link" href="visit.html">Plan a visit <span aria-hidden="true">→</span></a><button class="item-share-button" type="button" data-share-type="exhibition" data-share-id="${escapeHtml(exhibition.id)}" aria-label="Share ${escapeHtml(exhibition.title)}">Share <span aria-hidden="true">↗</span></button></div></div>
  </article>`;
}

function renderHome() {
  const hero = homeData.hero;
  document.querySelector("#home-eyebrow").textContent = hero.eyebrow;
  document.querySelector("#home-title").innerHTML = `${escapeHtml(hero.title)}<br><em>${escapeHtml(hero.emphasis)}</em>`;
  document.querySelector("#home-description").textContent = hero.description;
  const heroImage = document.querySelector("#home-image");
  heroImage.src = hero.image;
  heroImage.alt = hero.imageAlt;
  const featuredArtworks = homeData.featuredArtworkIds
    .map((id) => content.artworks.find((artwork) => artwork.id === id))
    .filter(Boolean);
  renderArtworkCards(document.querySelector("#home-artwork-grid"), featuredArtworks);
  document.querySelector("#home-gallery-place").textContent = `${content.site.name} · ${content.site.location}`;
  renderArtistCards(document.querySelector("#home-artist-grid"), content.artists.slice(0, 3));
  renderProductCards(document.querySelector("#home-shop-grid"), content.products.slice(0, 4));
  document.querySelector("#home-exhibition").innerHTML = content.exhibitions.slice(0, 1).map(exhibitionCard).join("");
  document.querySelector("#home-exhibition-title").textContent = content.exhibitions[0]?.title || content.site.name;
  renderGoogleReviews();
}

function renderGoogleReviews() {
  const reviews = Array.isArray(content.reviews) ? content.reviews : [];
  if (!reviews.length) return;
  const sectionSettings = {
    eyebrow: "NOTES FROM OUR VISITORS",
    title: "Words from visitors",
    autoplay: true,
    intervalSeconds: 6,
    ...content.homepage?.reviewSection
  };
  const section = document.querySelector("#google-reviews");
  const track = document.querySelector("#google-review-track");
  track.innerHTML = reviews.map((review, index) => {
    const rating = Number(review.rating);
    const stars = `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
    const fullText = Array.from(review.text.trim());
    const excerpt = fullText.length > 240 ? `${fullText.slice(0, 237).join("").trimEnd()}…` : fullText.join("");
    return `<article class="google-review-card" role="group" aria-roledescription="slide" aria-label="Review ${index + 1} of ${reviews.length}">
      <div class="google-review-meta"><span class="google-review-stars" aria-label="${rating} out of 5 stars">${stars}</span><span>Google review</span></div>
      <blockquote>“${escapeHtml(excerpt)}”</blockquote>
      <footer><span class="google-review-avatar" aria-hidden="true">${escapeHtml(review.author.trim().slice(0, 1).toUpperCase())}</span><strong>${escapeHtml(review.author)}</strong></footer>
    </article>`;
  }).join("");
  const originals = Array.from(track.children);
  if (reviews.length > 1) {
    track.append(...originals.map((card) => {
      const clone = card.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      return clone;
    }));
  }
  document.querySelector("#google-review-eyebrow").textContent = sectionSettings.eyebrow;
  document.querySelector("#google-review-title-text").textContent = sectionSettings.title;
  document.querySelector("#google-review-summary").textContent = `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"} shared by visitors`;
  document.querySelector("#google-review-all-link").href = content.site.mapUrl;
  section.hidden = false;
  document.querySelector("#google-review-total").textContent = String(reviews.length).padStart(2, "0");
  const controls = document.querySelector("#google-review-controls");
  const pauseButton = document.querySelector("#google-review-toggle-play");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let autoPlayTimer;
  let normalizeTimer;
  let isPausedByUser = reducedMotion.matches;
  let isHovering = false;
  let isFocused = false;
  const getCarouselMetrics = () => {
    const firstCard = track.querySelector(".google-review-card");
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    const pitch = firstCard.getBoundingClientRect().width + gap;
    return { pitch };
  };
  const updatePosition = () => {
    const { pitch } = getCarouselMetrics();
    const activeIndex = Math.round(track.scrollLeft / pitch) % reviews.length;
    document.querySelector("#google-review-current").textContent = String(activeIndex + 1).padStart(2, "0");
    controls.hidden = reviews.length < 2;
  };
  const jumpTo = (left) => {
    track.style.scrollBehavior = "auto";
    track.scrollLeft = left;
    track.style.removeProperty("scroll-behavior");
    updatePosition();
  };
  const goToReview = (offset) => {
    const { pitch } = getCarouselMetrics();
    const activeIndex = Math.round(track.scrollLeft / pitch) % reviews.length;
    const nextIndex = (activeIndex + offset + reviews.length) % reviews.length;
    const targetIndex = offset > 0 && activeIndex === reviews.length - 1 ? reviews.length : nextIndex;
    clearTimeout(normalizeTimer);
    track.scrollTo({ left: targetIndex * pitch, behavior: reducedMotion.matches ? "auto" : "smooth" });
    if (targetIndex >= reviews.length) {
      normalizeTimer = window.setTimeout(() => jumpTo(0), 500);
    }
    refreshAutoplay();
  };
  const refreshAutoplay = () => {
    clearInterval(autoPlayTimer);
    pauseButton.hidden = !sectionSettings.autoplay || reviews.length < 2;
    pauseButton.textContent = isPausedByUser ? "▶" : "Ⅱ";
    pauseButton.setAttribute("aria-label", isPausedByUser ? "Play automatic reviews" : "Pause automatic reviews");
    if (sectionSettings.autoplay && reviews.length > 1 && !isPausedByUser && !isHovering && !isFocused && !document.hidden) {
      autoPlayTimer = window.setInterval(() => goToReview(1), sectionSettings.intervalSeconds * 1000);
    }
  };
  document.querySelector("#google-review-previous").addEventListener("click", () => goToReview(-1));
  document.querySelector("#google-review-next").addEventListener("click", () => goToReview(1));
  pauseButton.addEventListener("click", () => {
    isPausedByUser = !isPausedByUser;
    refreshAutoplay();
  });
  track.addEventListener("scroll", () => {
    updatePosition();
    clearTimeout(normalizeTimer);
    normalizeTimer = window.setTimeout(() => {
      const { pitch } = getCarouselMetrics();
      const rawIndex = Math.round(track.scrollLeft / pitch);
      if (rawIndex >= reviews.length) jumpTo((rawIndex % reviews.length) * pitch);
    }, 350);
  }, { passive: true });
  section.addEventListener("pointerenter", () => {
    isHovering = true;
    refreshAutoplay();
  });
  section.addEventListener("pointerleave", () => {
    isHovering = false;
    refreshAutoplay();
  });
  section.addEventListener("focusin", () => {
    isFocused = true;
    refreshAutoplay();
  });
  section.addEventListener("focusout", (event) => {
    if (!section.contains(event.relatedTarget)) {
      isFocused = false;
      refreshAutoplay();
    }
  });
  document.addEventListener("visibilitychange", refreshAutoplay);
  reducedMotion.addEventListener?.("change", (event) => {
    if (event.matches) isPausedByUser = true;
    refreshAutoplay();
  });
  window.addEventListener("resize", updatePosition);
  updatePosition();
  refreshAutoplay();
  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToReview(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goToReview(1);
    }
  });
}

function renderCollection() {
  const filters = document.querySelector("#filter-list");
  const mediums = ["All", ...new Set(content.artworks.map((artwork) => artwork.medium))];
  filters.innerHTML = mediums.map((medium, index) => `<button class="filter-button${index === 0 ? " is-active" : ""}" type="button" data-filter="${escapeHtml(medium)}" aria-pressed="${index === 0}">${index === 0 ? "All works" : escapeHtml(medium)}</button>`).join("");
  renderArtworks();
  filters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    activeFilter = button.dataset.filter;
    filters.querySelectorAll("[data-filter]").forEach((filter) => {
      const selected = filter === button;
      filter.classList.toggle("is-active", selected);
      filter.setAttribute("aria-pressed", String(selected));
    });
    renderArtworks();
  });
  document.querySelector("#art-search").addEventListener("input", renderArtworks);
}

function renderArtworks() {
  const query = document.querySelector("#art-search").value.trim().toLocaleLowerCase();
  const matches = content.artworks.filter((artwork) => {
    const matchesFilter = activeFilter === "All" || artwork.medium === activeFilter;
    const matchesSearch = `${artwork.title} ${artwork.artist} ${artwork.medium} ${artwork.year}`.toLocaleLowerCase().includes(query);
    return matchesFilter && matchesSearch;
  });
  document.querySelector("#results-count").textContent = `${matches.length} ${matches.length === 1 ? "work" : "works"}`;
  document.querySelector("#empty-state").hidden = matches.length > 0;
  renderArtworkCards(document.querySelector("#artwork-grid"), matches);
}

function renderExhibitions() {
  document.querySelector("#exhibition-grid").innerHTML = content.exhibitions.map(exhibitionCard).join("");
}

function renderVisit() {
  document.querySelector("#visit-location").textContent = content.site.location;
  document.querySelector("#visit-image-name").textContent = content.site.name;
  document.querySelector("#visit-image-location").textContent = content.site.location;
  document.querySelector("#map-location-name").textContent = content.site.name;
  document.querySelector("#map-location-detail").textContent = content.site.location;
  const visitImage = content.exhibitions[0];
  const image = document.querySelector("#visit-image");
  image.src = visitImage?.image || homeData.hero.image;
  image.alt = visitImage?.alt || homeData.hero.imageAlt;
  document.querySelector("#map-link").href = mapLink;
  document.querySelector("#map-directions-link").href = mapLink;
  document.querySelector("#map-frame").innerHTML = `<iframe src="${escapeHtml(content.site.mapEmbedUrl)}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" title="Map showing ${escapeHtml(content.site.name)} in ${escapeHtml(content.site.location)}"></iframe>`;
  document.querySelector("#visit-date").min = new Date().toISOString().slice(0, 10);
  document.querySelector("#booking-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    const date = new Date(`${formData.get("date")}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const button = form.querySelector('button[type="submit"]');
    const feedback = document.querySelector("#booking-feedback");
    button.disabled = true;
    setFormFeedback(feedback, "pending", "Sending your request…");
    try {
      const result = await submitInquiry({
        type: "visit",
        name: formData.get("name"),
        email: formData.get("email"),
        subject: "Gallery visit request",
        message: `Preferred date: ${date}\nGuests: ${formData.get("guests")}\n\nPlease let me know if this date is available.`
      });
      setFormFeedback(feedback, "success", result.confirmationSent
        ? "Your request was sent. A confirmation email is on its way."
        : "Your request reached the gallery, but we couldn't send the confirmation email.");
      form.reset();
    } catch (error) {
      setFormFeedback(feedback, "error", error.message);
    } finally {
      button.disabled = false;
    }
  });
}

function showDetails(type, id) {
  const item = type === "artist"
    ? content.artists.find((artist) => artist.id === id)
    : content.artworks.find((artwork) => artwork.id === id) || homeData?.featuredArtworks.find((artwork) => artwork.id === id);
  if (!item) return;
  const title = type === "artist" ? item.name : item.title;
  const image = type === "artist" ? item.image : item.image;
  const byline = type === "artist" ? `${item.medium} · ${item.location}` : `${item.artist} · ${item.year} · ${item.medium}`;
  const description = type === "artist" ? item.bio : item.description;
  document.querySelector("#detail-content").innerHTML = `
    <img src="${escapeHtml(image)}" alt="${type === "artist" ? `Portrait of ${escapeHtml(title)}` : escapeHtml(item.alt)}" loading="lazy">
    <div class="detail-copy"><p class="eyebrow">${type === "artist" ? "Artist profile" : "From the collection"}</p><h2 id="detail-title">${escapeHtml(title)}</h2><p class="detail-byline">${escapeHtml(byline)}</p><p>${escapeHtml(description)}</p>${type === "artwork" ? `<div class="detail-actions"><button class="artwork-inquiry" type="button" data-inquire-artwork="${escapeHtml(item.id)}">Inquire about this work <span aria-hidden="true">→</span></button><button class="item-share-button" type="button" data-share-type="artwork" data-share-id="${escapeHtml(item.id)}" aria-label="Share ${escapeHtml(item.title)}">Share this artwork <span aria-hidden="true">↗</span></button></div>` : ""}</div>`;
  document.querySelector("#detail-dialog").showModal();
}

function showProductPhoto(id) {
  const product = content.products.find((item) => item.id === id);
  if (!product) return;
  document.querySelector("#detail-content").innerHTML = `
    <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.alt)}">
    <div class="detail-copy"><p class="eyebrow">From the gallery shop</p><h2 id="detail-title">${escapeHtml(product.name)}</h2><p class="detail-byline">${escapeHtml(product.detail)} · ${currency.format(product.price)}</p><button class="add-to-bag" type="button" data-add-product="${escapeHtml(product.id)}">Add to bag <span aria-hidden="true">＋</span></button></div>`;
  document.querySelector("#detail-dialog").showModal();
}

function updateCart() {
  const items = [...cart.entries()]
    .map(([id, quantity]) => ({ product: content.products.find((product) => product.id === id), quantity }))
    .filter((entry) => entry.product);
  const count = items.reduce((total, item) => total + item.quantity, 0);
  document.querySelector(".bag-count").textContent = String(count);
  document.querySelector(".bag-button").setAttribute("aria-label", `Open shopping bag, ${count} ${count === 1 ? "item" : "items"}`);
  document.querySelector("#cart-items").innerHTML = items.length ? items.map(({ product, quantity }) => `
    <div class="cart-line"><img src="${escapeHtml(product.image)}" alt="" loading="lazy"><div><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.detail)} · Qty ${quantity}</p></div><strong>${currency.format(product.price * quantity)}</strong></div>`).join("") : '<p class="cart-empty">Your bag is waiting for something lovely.</p>';
  const total = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  document.querySelector("#cart-total").innerHTML = `<span>Subtotal</span><span>${currency.format(total)}</span>`;
  document.querySelector("#checkout-button").disabled = items.length === 0;
}

function installInteractions() {
  document.querySelector("[data-open-cart]").addEventListener("click", () => document.querySelector("#cart-dialog").showModal());
  const inquiryDrawer = document.querySelector("#inquiry-drawer");
  const inquiryTab = document.querySelector("#inquiry-tab");
  inquiryTab.addEventListener("click", openInquiryDrawer);
  inquiryDrawer.addEventListener("close", () => {
    inquiryDrawer.classList.remove("is-open");
    inquiryTab.setAttribute("aria-expanded", "false");
  });
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
  document.querySelector("#checkout-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const orderItems = [...cart.entries()]
      .map(([id, quantity]) => ({ product: content.products.find((product) => product.id === id), quantity }))
      .filter((entry) => entry.product);
    if (!orderItems.length) return;
    const subtotal = orderItems.reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0);
    const values = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    const feedback = document.querySelector("#checkout-feedback");
    button.disabled = true;
    setFormFeedback(feedback, "pending", "Sending your order request…");
    try {
      const result = await submitInquiry({
        type: "order",
        name: values.get("name"),
        email: values.get("email"),
        subject: "Shop order request",
        message: [
          ...orderItems.map(({ product, quantity }) => `${product.name} — Qty ${quantity} — ${currency.format(product.price * quantity)}`),
          `Subtotal: ${currency.format(subtotal)}`,
          "Please let me know how to arrange payment and collection or delivery."
        ].join("\n")
      });
      setFormFeedback(feedback, "success", result.confirmationSent
        ? "Your order request was sent. A confirmation email is on its way."
        : "Your order reached the gallery, but we couldn't send the confirmation email.");
      cart.clear();
      persistCart();
      updateCart();
      form.reset();
    } catch (error) {
      setFormFeedback(feedback, "error", error.message);
    } finally {
      button.disabled = cart.size === 0;
    }
  });
  document.querySelector("#contact-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    const feedback = document.querySelector("#contact-feedback");
    button.disabled = true;
    setFormFeedback(feedback, "pending", "Sending your inquiry…");
    try {
      const result = await submitInquiry({
        type: document.querySelector("#contact-type").value,
        name: values.get("name"),
        email: values.get("email"),
        subject: document.querySelector("#contact-subject").value,
        message: values.get("message")
      });
      setFormFeedback(feedback, "success", result.confirmationSent
        ? "Your inquiry was sent. A confirmation email is on its way."
        : "Your inquiry reached the gallery, but we couldn't send the confirmation email.");
      form.reset();
    } catch (error) {
      setFormFeedback(feedback, "error", error.message);
    } finally {
      button.disabled = false;
    }
  });
  document.addEventListener("click", (event) => {
    const shareButton = event.target.closest("[data-share-type]");
    if (shareButton) {
      shareContent(shareButton.dataset.shareType, shareButton.dataset.shareId);
      return;
    }
    const artworkButton = event.target.closest("[data-artwork-id]");
    const artworkInquiry = event.target.closest("[data-inquire-artwork]");
    const artistButton = event.target.closest("[data-artist-id]");
    const productImage = event.target.closest("[data-product-image]");
    const productButton = event.target.closest("[data-add-product]");
    if (artworkInquiry) {
      const artwork = content.artworks.find((item) => item.id === artworkInquiry.dataset.inquireArtwork);
      if (!artwork) return;
      document.querySelector("#contact-type").value = "artwork";
      document.querySelector("#contact-subject").value = `Artwork inquiry: ${artwork.title}`;
      document.querySelector("#contact-message").value = `Hello, I’m interested in “${artwork.title}” by ${artwork.artist} (${artwork.year}). Please share more information.`;
      const detailDialog = document.querySelector("#detail-dialog");
      if (detailDialog.open) detailDialog.close();
      openInquiryDrawer();
    }
    if (artworkButton) showDetails("artwork", artworkButton.dataset.artworkId);
    if (artistButton) showDetails("artist", artistButton.dataset.artistId);
    if (productImage) showProductPhoto(productImage.dataset.productImage);
    if (productButton) {
      const id = productButton.dataset.addProduct;
      cart.set(id, (cart.get(id) || 0) + 1);
      persistCart();
      updateCart();
      showToast(`${content.products.find((product) => product.id === id).name} added to your bag`);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  });
}

async function initializeSite() {
  const response = await fetch(siteUrl("api/site"), { cache: "no-store" });
  if (!response.ok) throw new Error(`Website content request failed (${response.status}).`);
  content = await response.json();
  homeData = content.homepage;
  mapLink = escapeHtml(content.site.mapUrl);
  currency = new Intl.NumberFormat("en-NP", {
    style: "currency",
    currency: content.site.currency,
    maximumFractionDigits: 0
  });
  applyPageCopy();
  document.title = page === "home"
    ? `${content.site.name} — ${homeData.hero.title} ${homeData.hero.emphasis}`
    : `${content.pages[page]?.title || content.site.name} — ${content.site.name}`;
  renderShell();
  if (page === "home") {
    renderHome();
  }
  if (page === "collection") renderCollection();
  if (page === "artists") renderArtistCards(document.querySelector("#artist-grid"), content.artists, true);
  if (page === "exhibitions") renderExhibitions();
  if (page === "shop") renderProductCards(document.querySelector("#shop-grid"), content.products);
  if (page === "visit") renderVisit();
  updateCart();
  installInteractions();
  openSharedContent();
}

function openSharedContent() {
  const params = new URLSearchParams(window.location.search);
  const artworkId = params.get("artwork");
  if (page === "collection" && artworkId && content.artworks.some((artwork) => artwork.id === artworkId)) {
    showDetails("artwork", artworkId);
    return;
  }
  const exhibitionId = params.get("exhibition");
  if (page === "exhibitions" && exhibitionId) {
    const card = Array.from(document.querySelectorAll(".exhibition-card"))
      .find((element) => element.dataset.exhibitionId === exhibitionId);
    if (card) {
      card.classList.add("is-shared-target");
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
}

function applyPageCopy() {
  document.querySelectorAll("[data-page-copy]").forEach((element) => {
    const [section, key] = element.dataset.pageCopy.split(".");
    const value = content.pages[section]?.[key];
    if (value !== undefined) element.textContent = value;
  });
  const description = page === "home" ? homeData.hero.description : content.pages[page]?.description;
  if (description) document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  const shopNotice = document.querySelector("#shop-disclaimer");
  if (shopNotice) shopNotice.textContent = content.pages.shop.notice;
}

initializeSite().catch((error) => {
  console.error("Could not initialize the gallery page.", error);
  document.querySelector("#main").innerHTML = `<section class="page-intro section-wrap"><h1>This page could not load.</h1><p>${escapeHtml(error.message)}</p></section>`;
});
