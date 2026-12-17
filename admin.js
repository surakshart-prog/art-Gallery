const loginPanel = document.querySelector("#admin-login");
const studioApp = document.querySelector("#studio-app");
const loginFeedback = document.querySelector("#admin-login-feedback");
const publishStatus = document.querySelector("#publish-status");
const publishButton = document.querySelector("#publish-button");
const studioFeedback = document.querySelector("#studio-feedback");
const studioPanel = document.querySelector("#studio-panel");
const sidebarToggle = document.querySelector("#studio-menu-toggle");
const logoutButton = document.querySelector("#logout-button");
const defaultReviewSection = {
  eyebrow: "NOTES FROM OUR VISITORS",
  title: "Words from visitors",
  autoplay: true,
  intervalSeconds: 6
};

const collections = {
  artworks: {
    label: "Artworks",
    singular: "artwork",
    description: "Manage the works shown in your collection and homepage.",
    fields: [
      ["title", "Artwork title", "text", 120],
      ["artist", "Artist name", "text", 120],
      ["year", "Year", "text", 12],
      ["medium", "Medium", "text", 80],
      ["image", "Image URL or assets path", "text", 2048],
      ["alt", "Image description (alt text)", "text", 240],
      ["description", "Artwork story", "textarea", 600]
    ],
    empty: () => ({ id: newId("artwork"), title: "", artist: "", year: "", medium: "", image: "", alt: "", description: "" })
  },
  artists: {
    label: "Artists",
    singular: "artist",
    description: "Edit artist profiles and the people featured across your website.",
    fields: [
      ["name", "Artist name", "text", 120],
      ["medium", "Practice / medium", "text", 100],
      ["location", "Based in", "text", 100],
      ["image", "Portrait URL or assets path", "text", 2048],
      ["bio", "Artist biography", "textarea", 1200]
    ],
    empty: () => ({ id: newId("artist"), name: "", medium: "", location: "", image: "", bio: "" })
  },
  exhibitions: {
    label: "Exhibitions",
    singular: "exhibition",
    description: "Keep current and upcoming exhibition details up to date.",
    fields: [
      ["title", "Exhibition title", "text", 140],
      ["date", "Dates / status", "text", 100],
      ["venue", "Venue", "text", 120],
      ["image", "Image URL or assets path", "text", 2048],
      ["alt", "Image description (alt text)", "text", 240],
      ["description", "Exhibition description", "textarea", 1000]
    ],
    empty: () => ({ id: newId("exhibition"), title: "", date: "", venue: "", image: "", alt: "", description: "" })
  },
  products: {
    label: "Shop",
    singular: "product",
    description: "Update shop products, descriptions, images, and prices.",
    fields: [
      ["name", "Product name", "text", 140],
      ["detail", "Short details", "text", 180],
      ["price", "Price", "number", 12],
      ["image", "Image URL or assets path", "text", 2048],
      ["alt", "Image description (alt text)", "text", 240]
    ],
    empty: () => ({ id: newId("product"), name: "", detail: "", price: 0, image: "", alt: "" })
  },
  reviews: {
    label: "Google reviews",
    singular: "review",
    description: "Add real Google reviews one at a time. Paste the reviewer and review text; the homepage links back to your Google listing.",
    fields: [
      ["author", "Reviewer name", "text", 120],
      ["rating", "Star rating (1–5)", "number", 1, { min: 1, max: 5 }],
      ["text", "Review text", "textarea", 1200]
    ],
    empty: () => ({ id: newId("review"), author: "", rating: 5, text: "" })
  }
};

const sections = {
  overview: ["Overview", "WEBSITE STUDIO", "See the content that powers your website and jump straight into an edit."],
  home: ["Homepage", "HOME", "Edit the landing page, choose what appears on it, and keep it current."],
  pages: ["Page text", "YOUR PAGES", "Change the headings and descriptions on each public page."],
  site: ["Gallery details", "YOUR GALLERY", "Manage your gallery identity, contact details, map, and social links."],
  artworks: ["Artworks", "COLLECTION", "Add and edit artwork records used across the site."],
  artists: ["Artists", "PEOPLE", "Manage artist portraits, biographies, and profile details."],
  exhibitions: ["Exhibitions", "WHAT'S ON", "Publish exhibition descriptions and artwork imagery."],
  products: ["Shop", "SHOP", "Manage the products visitors can browse and add to their bag."],
  reviews: ["Google reviews", "VISITOR NOTES", "Add and publish visitor reviews on the homepage."]
};

const pageFields = {
  collection: {
    label: "Collection page",
    fields: [["eyebrow", "Small heading", "text", 100], ["title", "Page title", "text", 120], ["description", "Description", "textarea", 600]]
  },
  artists: {
    label: "Artists page",
    fields: [["eyebrow", "Small heading", "text", 100], ["title", "Page title", "text", 120], ["description", "Description", "textarea", 600]]
  },
  exhibitions: {
    label: "Exhibitions page",
    fields: [["eyebrow", "Small heading", "text", 100], ["title", "Page title", "text", 120], ["description", "Description", "textarea", 600]]
  },
  shop: {
    label: "Shop page",
    fields: [["eyebrow", "Small heading", "text", 100], ["title", "Page title", "text", 120], ["description", "Description", "textarea", 600], ["notice", "Shop notice", "textarea", 400]]
  },
  visit: {
    label: "Visit page",
    fields: [
      ["eyebrow", "Small heading", "text", 100], ["title", "Page title", "text", 120], ["description", "Description", "textarea", 600],
      ["visitLineOne", "Visit message — first line", "text", 100], ["visitLineTwo", "Visit message — second line", "text", 100],
      ["locationLabel", "Location label", "text", 80], ["hoursLabel", "Opening hours label", "text", 80],
      ["openingHours", "Opening hours / directions", "textarea", 400],
      ["bookingEyebrow", "Booking section label", "text", 100],
      ["bookingTitle", "Booking form title", "text", 120], ["bookingDescription", "Booking note", "textarea", 500],
      ["mapEyebrow", "Map section label", "text", 100], ["mapTitle", "Map heading", "text", 120]
    ]
  }
};

let siteData;
let savedSnapshot = "";
let activeSection = "overview";

function newId(prefix) {
  const suffix = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix.toLowerCase()}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

async function requestJson(url, options = {}) {
  const response = await fetch(new URL(url.replace(/^\/+/, ""), document.baseURI), { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}

function getPath(object, path) {
  return path.split(".").reduce((value, part) => value?.[part], object);
}

function setPath(object, path, value) {
  const parts = path.split(".");
  const key = parts.pop();
  const target = parts.reduce((current, part) => current[part], object);
  target[key] = value;
}

function fieldMarkup(path, label, value, type = "text", maxLength = 600, options = {}) {
  const id = `field-${path.replace(/[^a-zA-Z0-9-]/g, "-")}`;
  const required = options.required === false ? "" : " required";
  const wide = type === "textarea" || options.wide ? " field-wide" : "";
  const imageField = path.endsWith(".image");
  let control;
  if (type === "textarea") {
    control = `<textarea id="${id}" data-bind="${escapeHtml(path)}" maxlength="${maxLength}" rows="${options.rows || 3}"${required}>${escapeHtml(value)}</textarea>`;
  } else if (type === "checkbox") {
    control = `<input id="${id}" type="checkbox" data-bind="${escapeHtml(path)}"${value ? " checked" : ""}>`;
  } else {
    const numberAttributes = type === "number"
      ? ` min="${options.min ?? 0}"${options.max === undefined ? "" : ` max="${options.max}"`} step="${options.step || 1}"`
      : "";
    control = `<input id="${id}" type="${type}" data-bind="${escapeHtml(path)}" maxlength="${maxLength}" value="${escapeHtml(value)}"${numberAttributes}${required}>`;
  }
  const imagePreview = imageField && value
    ? `<img class="studio-image-preview" src="${escapeHtml(imageUrl(value))}" alt="Current image preview">`
    : "";
  const uploader = imageField
    ? `<label class="studio-upload-button" for="${id}-upload">Upload image<input id="${id}-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-upload-for="${escapeHtml(path)}"></label><small class="studio-upload-hint">JPEG, PNG, WebP or GIF · up to 8 MB</small>${imagePreview}`
    : "";
  const labelMarkup = type === "checkbox" ? "" : `<label for="${id}">${label}</label>`;
  const checkboxLabel = type === "checkbox" ? `<label for="${id}">${label}</label>` : "";
  return `<div class="studio-field${wide}${type === "checkbox" ? " studio-checkbox-field" : ""}">${labelMarkup}${control}${checkboxLabel}${uploader}</div>`;
}

function imageUrl(path) {
  return /^https:\/\//i.test(path) ? path : new URL(path.replace(/^\/+/, ""), document.baseURI).href;
}

function fieldGroup(title, description, fields) {
  return `<section class="studio-card"><div class="studio-card-heading"><div><h2>${title}</h2>${description ? `<p>${description}</p>` : ""}</div></div><div class="studio-form-grid">${fields.join("")}</div></section>`;
}

function updateDirtyState() {
  const dirty = JSON.stringify(siteData) !== savedSnapshot;
  publishStatus.textContent = dirty ? "Unsaved changes" : "All changes saved";
  publishStatus.classList.toggle("is-dirty", dirty);
  publishButton.disabled = !dirty;
  window.onbeforeunload = dirty ? (event) => {
    event.preventDefault();
    event.returnValue = "";
  } : null;
}

function renderOverview() {
  const counts = Object.entries(collections).map(([key, config]) => `
    <button class="studio-stat-card" type="button" data-open-section="${key}">
      <span class="studio-stat-value">${siteData[key].length}</span><span class="studio-stat-label">${config.label}</span><span class="studio-stat-action">Manage ${config.label.toLowerCase()} →</span>
    </button>`).join("");
  return `<div class="studio-stats">${counts}</div>
    <section class="studio-card studio-overview-tip"><span class="studio-tip-icon" aria-hidden="true">✦</span><div><h2>Start with your gallery</h2><p>Add your real artworks and photos first. Homepage highlights are selected from the artwork collection, so you only need to manage each work once.</p></div><button class="text-button" type="button" data-open-section="artworks">Manage artwork →</button></section>`;
}

function renderHome() {
  siteData.homepage.reviewSection = { ...defaultReviewSection, ...siteData.homepage.reviewSection };
  const heroFields = [
    fieldMarkup("homepage.hero.eyebrow", "Small heading", siteData.homepage.hero.eyebrow, "text", 100),
    fieldMarkup("homepage.hero.title", "Main headline", siteData.homepage.hero.title, "text", 100),
    fieldMarkup("homepage.hero.emphasis", "Headline emphasis", siteData.homepage.hero.emphasis, "text", 100),
    fieldMarkup("homepage.hero.image", "Hero image URL or assets path", siteData.homepage.hero.image, "text", 2048),
    fieldMarkup("homepage.hero.description", "Hero description", siteData.homepage.hero.description, "textarea", 600),
    fieldMarkup("homepage.hero.imageAlt", "Hero image description (alt text)", siteData.homepage.hero.imageAlt, "text", 240)
  ];
  const homePageFields = Object.entries(siteData.pages.home).filter(([key]) => key !== "introEyebrow").map(([key, value]) =>
    fieldMarkup(`pages.home.${key}`, key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase()), value, "text", 160));
  const reviewSectionFields = [
    fieldMarkup("homepage.reviewSection.eyebrow", "Small heading", siteData.homepage.reviewSection.eyebrow, "text", 100),
    fieldMarkup("homepage.reviewSection.title", "Section title", siteData.homepage.reviewSection.title, "text", 100),
    fieldMarkup("homepage.reviewSection.autoplay", "Automatically rotate reviews", siteData.homepage.reviewSection.autoplay, "checkbox"),
    fieldMarkup("homepage.reviewSection.intervalSeconds", "Seconds between reviews", siteData.homepage.reviewSection.intervalSeconds, "number", 2, { min: 3, max: 30 })
  ];
  const featured = siteData.artworks.map((artwork) => `
    <label class="studio-select-card"><input type="checkbox" data-featured-id="${escapeHtml(artwork.id)}"${siteData.homepage.featuredArtworkIds.includes(artwork.id) ? " checked" : ""}>
    ${artwork.image ? `<img src="${escapeHtml(artwork.image)}" alt="" loading="lazy">` : ""}
    <span><strong>${escapeHtml(artwork.title || "Untitled artwork")}</strong><small>${escapeHtml(artwork.artist || "Add an artist")} · ${escapeHtml(artwork.medium || "Medium not set")}</small></span></label>`).join("");
  return `${fieldGroup("Homepage hero", "The first things visitors see on your homepage.", heroFields)}
    ${fieldGroup("Homepage sections", "Change section headings without touching the design.", homePageFields)}
    ${fieldGroup("Visitor reviews", "Customize the reviews heading and automatic carousel timing.", reviewSectionFields)}
    <section class="studio-card"><div class="studio-card-heading"><div><h2>Featured artwork</h2><p>Select up to eight existing works. Add new works in Artworks first.</p></div></div><div class="studio-select-grid">${featured || '<p class="studio-empty">Add artwork records before featuring them here.</p>'}</div></section>`;
}

function renderPages() {
  return Object.entries(pageFields).map(([page, config]) => {
    const fields = config.fields.map(([key, label, type, maxLength]) =>
      fieldMarkup(`pages.${page}.${key}`, label, siteData.pages[page][key], type, maxLength));
    return `<details class="studio-card studio-page-card"><summary><span><strong>${config.label}</strong><small>Edit title, description, and page-specific copy</small></span><span class="studio-edit-label">Edit page <span aria-hidden="true">⌄</span></span></summary><div class="studio-form-grid">${fields.join("")}</div></details>`;
  }).join("");
}

function renderSiteSettings() {
  siteData.site.socialLinks ||= {};
  const fields = [
    fieldMarkup("site.name", "Gallery name", siteData.site.name, "text", 100),
    fieldMarkup("site.location", "Location", siteData.site.location, "text", 140),
    fieldMarkup("site.tagline", "Short tagline", siteData.site.tagline, "text", 160),
    fieldMarkup("site.currency", "Product price currency (e.g. NPR)", siteData.site.currency, "text", 3),
    fieldMarkup("site.contactEmail", "Orders and visit requests email", siteData.site.contactEmail, "email", 254),
    fieldMarkup("site.mapUrl", "Google Maps / reviews URL", siteData.site.mapUrl, "text", 2048),
    fieldMarkup("site.mapEmbedUrl", "Google Maps embed URL", siteData.site.mapEmbedUrl, "textarea", 2048)
  ];
  const socialFields = [
    fieldMarkup("site.socialLinks.facebook", "Facebook profile URL", siteData.site.socialLinks.facebook, "url", 2048, { required: false }),
    fieldMarkup("site.socialLinks.instagram", "Instagram profile URL", siteData.site.socialLinks.instagram, "url", 2048, { required: false }),
    fieldMarkup("site.socialLinks.tiktok", "TikTok profile URL", siteData.site.socialLinks.tiktok, "url", 2048, { required: false }),
    fieldMarkup("site.socialLinks.youtube", "YouTube channel URL", siteData.site.socialLinks.youtube, "url", 2048, { required: false })
  ];
  return `${fieldGroup("Gallery identity and contact", "Orders and visit requests are sent to this email address.", fields)}
    ${fieldGroup("Social media", "Add the full HTTPS profile URL for each account you want shown in the website footer. Leave unused accounts blank.", socialFields)}`;
}

function renderCollection(type) {
  const config = collections[type];
  const records = siteData[type].map((record, index) => {
    const title = record.title || record.name || record.author || "Untitled";
    const subtitle = [record.artist || record.medium || record.venue || record.detail, record.year || record.date,
      record.rating ? `${record.rating}/5 stars` : ""].filter(Boolean).join(" · ");
    const fields = config.fields.map(([key, label, fieldType, maxLength, options]) =>
      fieldMarkup(`${type}.${index}.${key}`, label, record[key], fieldType, maxLength, options));
    const image = record.image ? `<img class="studio-record-thumb" src="${escapeHtml(record.image)}" alt="" loading="lazy">` : '<span class="studio-record-thumb studio-record-placeholder" aria-hidden="true">✦</span>';
    return `<div class="studio-record-row"><details class="studio-record"><summary>${image}<span class="studio-record-summary"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle || record.id)}</small></span><span class="studio-edit-label">Edit <span aria-hidden="true">⌄</span></span></summary><div class="studio-record-fields"><p class="studio-record-id">Content ID: <code>${escapeHtml(record.id)}</code></p><div class="studio-form-grid">${fields.join("")}</div></div></details><button class="studio-delete-quick" type="button" data-delete-record="${index}" data-record-type="${type}" aria-label="Delete ${escapeHtml(config.singular)}: ${escapeHtml(title)}">Delete</button></div>`;
  }).join("");
  const hint = type === "reviews"
    ? `${siteData.reviews.length} reviews · Add each review manually. The Google Maps iframe is a listing/map, not an individual review.`
    : `${siteData[type].length} ${config.label.toLowerCase()} · Image URLs can be HTTPS or paths in <code>assets/</code>.`;
  return `<div class="studio-collection-toolbar"><p>${hint}</p><button class="button button-dark" type="button" data-add-record="${type}">Add ${config.singular} <span aria-hidden="true">+</span></button></div><div class="studio-record-list">${records || `<section class="studio-card studio-empty">No ${config.label.toLowerCase()} yet. Add your first ${config.singular} to get started.</section>`}</div>`;
}

function findIncompleteRecord() {
  for (const [type, config] of Object.entries(collections)) {
    for (const [index, record] of siteData[type].entries()) {
      for (const [key, label] of config.fields) {
        if (key === "rating" && Number.isInteger(record[key]) && record[key] >= 1 && record[key] <= 5) continue;
        if (key === "price") continue;
        if (key === "rating") return { type, index, key, label, singular: config.singular };
        if (typeof record[key] !== "string" || !record[key].trim()) {
          return { type, index, key, label, singular: config.singular };
        }
      }
    }
  }
  return null;
}

function renderSection(section) {
  activeSection = section;
  const [title, eyebrow, description] = sections[section];
  document.querySelector("#studio-title").innerHTML = `${title}<span class="heading-period">.</span>`;
  document.querySelector("#studio-eyebrow").textContent = eyebrow;
  document.querySelector("#studio-description").textContent = description;
  const contentCount = collections[section] ? `${siteData[section].length} records` : "";
  document.querySelector("#studio-count").textContent = contentCount;
  studioFeedback.textContent = "";
  if (section === "overview") studioPanel.innerHTML = renderOverview();
  else if (section === "home") studioPanel.innerHTML = renderHome();
  else if (section === "pages") studioPanel.innerHTML = renderPages();
  else if (section === "site") studioPanel.innerHTML = renderSiteSettings();
  else studioPanel.innerHTML = renderCollection(section);
  document.querySelectorAll("[data-section]").forEach((button) => {
    const selected = button.dataset.section === section;
    button.classList.toggle("is-active", selected);
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  updateDirtyState();
}

function updateBoundField(input) {
  if (!input.dataset.bind) return;
  const value = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
  setPath(siteData, input.dataset.bind, value);
  if (input.dataset.bind.endsWith(".image")) {
    const container = input.closest(".studio-field");
    let preview = container.querySelector(".studio-image-preview");
    if (!value) {
      preview?.remove();
    } else if (preview) {
      preview.src = imageUrl(value);
    } else {
      container.insertAdjacentHTML("beforeend", `<img class="studio-image-preview" src="${escapeHtml(imageUrl(value))}" alt="Current image preview">`);
    }
  }
  updateDirtyState();
}

function showStudio() {
  loginPanel.hidden = true;
  studioApp.hidden = false;
  renderSection("overview");
}

function newRecord(type) {
  siteData[type].push(collections[type].empty());
  renderSection(type);
  const last = studioPanel.querySelector(".studio-record-list .studio-record:last-child");
  if (last) {
    last.open = true;
    last.scrollIntoView({ behavior: "smooth", block: "start" });
    last.querySelector("input:not([type=number]), textarea")?.focus({ preventScroll: true });
  }
}

document.querySelector("#admin-login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  loginFeedback.textContent = "";
  const username = new FormData(event.currentTarget).get("username");
  const password = new FormData(event.currentTarget).get("password");
  try {
    await requestJson("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    siteData = await requestJson("/api/site");
    siteData.reviews ||= [];
    siteData.homepage.reviewSection = { ...defaultReviewSection, ...siteData.homepage.reviewSection };
    savedSnapshot = JSON.stringify(siteData);
    showStudio();
  } catch (error) {
    loginFeedback.textContent = error.message;
  }
});

const mobileSidebar = window.matchMedia("(max-width: 700px)");
const setSidebarCollapsed = (collapsed) => {
  studioApp.classList.toggle("is-sidebar-collapsed", collapsed);
  sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  sidebarToggle.setAttribute("aria-label", collapsed ? "Show sidebar" : "Hide sidebar");
};

document.querySelector("#studio-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-section]");
  if (!button) return;
  renderSection(button.dataset.section);
  if (mobileSidebar.matches) setSidebarCollapsed(true);
});

setSidebarCollapsed(mobileSidebar.matches);
sidebarToggle.addEventListener("click", () => {
  setSidebarCollapsed(!studioApp.classList.contains("is-sidebar-collapsed"));
});
mobileSidebar.addEventListener("change", (event) => setSidebarCollapsed(event.matches));
document.addEventListener("click", (event) => {
  if (!mobileSidebar.matches || studioApp.classList.contains("is-sidebar-collapsed")) return;
  const sidebar = document.querySelector("#studio-sidebar");
  if (!sidebar.contains(event.target) && !sidebarToggle.contains(event.target)) setSidebarCollapsed(true);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobileSidebar.matches) setSidebarCollapsed(true);
});

logoutButton.addEventListener("click", async () => {
  if (JSON.stringify(siteData) !== savedSnapshot &&
      !window.confirm("You have unpublished changes. Sign out and discard them?")) return;
  logoutButton.disabled = true;
  studioFeedback.textContent = "";
  try {
    await requestJson("/api/admin/logout", { method: "POST" });
    siteData = undefined;
    savedSnapshot = "";
    window.onbeforeunload = null;
    studioApp.hidden = true;
    loginFeedback.textContent = "";
    document.querySelector("#admin-login-form").reset();
    loginPanel.hidden = false;
    document.querySelector("#admin-password").focus();
  } catch (error) {
    studioFeedback.textContent = error.message;
  } finally {
    logoutButton.disabled = false;
  }
});

studioPanel.addEventListener("input", (event) => updateBoundField(event.target));
studioPanel.addEventListener("change", (event) => {
  const uploadInput = event.target.closest("[data-upload-for]");
  if (uploadInput?.files?.[0]) {
    uploadImage(uploadInput);
    return;
  }
  if (event.target.matches("[data-featured-id]")) {
    const selected = [...studioPanel.querySelectorAll("[data-featured-id]:checked")];
    if (selected.length > 8) {
      event.target.checked = false;
      studioFeedback.textContent = "Choose no more than eight homepage artworks.";
    } else {
      siteData.homepage.featuredArtworkIds = selected.map((input) => input.dataset.featuredId);
      studioFeedback.textContent = "";
    }
    updateDirtyState();
  }
});

async function uploadImage(input) {
  const file = input.files[0];
  const path = input.dataset.uploadFor;
  const field = [...studioPanel.querySelectorAll("[data-bind]")].find((candidate) => candidate.dataset.bind === path);
  if (!file || !field) return;
  const hint = input.closest(".studio-field").querySelector(".studio-upload-hint");
  hint.textContent = `Uploading ${file.name}…`;
  try {
    const result = await requestJson("/api/admin/upload", {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file
    });
    field.value = result.path;
    setPath(siteData, path, result.path);
    const preview = input.closest(".studio-field").querySelector(".studio-image-preview");
    if (preview) preview.src = imageUrl(result.path);
    else input.closest(".studio-field").insertAdjacentHTML("beforeend", `<img class="studio-image-preview" src="${escapeHtml(imageUrl(result.path))}" alt="Uploaded image preview">`);
    hint.textContent = `Uploaded ${file.name}`;
    updateDirtyState();
  } catch (error) {
    hint.textContent = error.message;
  } finally {
    input.value = "";
  }
}

studioPanel.addEventListener("click", (event) => {
  const openButton = event.target.closest("[data-open-section]");
  if (openButton) {
    renderSection(openButton.dataset.openSection);
    return;
  }
  const addButton = event.target.closest("[data-add-record]");
  if (addButton) {
    newRecord(addButton.dataset.addRecord);
    return;
  }
  const deleteButton = event.target.closest("[data-delete-record]");
  if (deleteButton) {
    event.preventDefault();
    event.stopPropagation();
    const type = deleteButton.dataset.recordType;
    const index = Number(deleteButton.dataset.deleteRecord);
    const record = siteData[type][index];
    const consequence = type === "artworks" ? " This will also remove it from homepage selections." : "";
    if (!window.confirm(`Delete "${record.title || record.name || record.author || "this record"}"?${consequence}`)) return;
    siteData[type].splice(index, 1);
    if (type === "artworks") {
      siteData.homepage.featuredArtworkIds = siteData.homepage.featuredArtworkIds.filter((id) => id !== record.id);
    }
    renderSection(type);
  }
});

publishButton.addEventListener("click", async () => {
  const incomplete = findIncompleteRecord();
  if (incomplete) {
    renderSection(incomplete.type);
    const record = studioPanel.querySelectorAll(".studio-record")[incomplete.index];
    if (record) record.open = true;
    const field = studioPanel.querySelector(`[data-bind="${incomplete.type}.${incomplete.index}.${incomplete.key}"]`);
    studioFeedback.textContent = `Complete “${incomplete.label}” for this ${incomplete.singular} before publishing.`;
    field?.focus();
    return;
  }
  publishButton.disabled = true;
  publishStatus.textContent = "Publishing…";
  studioFeedback.textContent = "";
  try {
    await requestJson("/api/admin/site", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(siteData)
    });
    savedSnapshot = JSON.stringify(siteData);
    publishStatus.textContent = "Published to website";
    publishStatus.classList.remove("is-dirty");
    window.onbeforeunload = null;
  } catch (error) {
    publishStatus.textContent = "Not published";
    studioFeedback.textContent = error.message;
    publishButton.disabled = false;
  }
});

async function initializeStudio() {
  try {
    const status = await requestJson("/api/admin/status");
    if (status.authenticated) {
      siteData = await requestJson("/api/site");
      siteData.site.contactEmail ||= "info@dailoart.com.np";
      siteData.reviews ||= [];
      siteData.homepage.reviewSection = { ...defaultReviewSection, ...siteData.homepage.reviewSection };
      savedSnapshot = JSON.stringify(siteData);
      showStudio();
      return;
    }
    loginPanel.hidden = false;
    studioApp.hidden = true;
  } catch (error) {
    loginPanel.hidden = false;
    loginFeedback.textContent = `Website content could not be loaded: ${error.message}`;
  }
}

initializeStudio();
