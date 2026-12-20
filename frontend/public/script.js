// The photos come from the database. Admins add and delete them at /admin.
let photos = [];
let cards = [];
let chosen = "all";

const names = {
  marriage: "Marriage", birthday: "Birthday", mangala: "Mangala Snanam",
  engagement: "Engagement", entrance_gate: "Entrance Gate",
};
const list = document.querySelector(".photo-list");
const section = document.querySelector("#gallery");
const empty = document.querySelector(".empty");
const viewer = document.querySelector(".viewer");
const arrows = document.querySelector(".gallery-arrows");
const counter = document.querySelector(".photo-counter");
const morePhotos = document.createElement("button");
morePhotos.type = "button";
morePhotos.className = "gallery-action view-all-button";
morePhotos.textContent = "Load more photos";
morePhotos.hidden = true;
list.after(morePhotos);
let page = 1;
let totalPages = 1;
let loading = false;
let requestId = 0;

// Build every photo card once. Changing category only hides or shows cards,
// so photos are not loaded again.
function buildCards() {
  list.innerHTML = "";
  cards = photos.map((photo, i) => {
    const card = document.createElement("button");
    card.className = "photo-card";
    const img = document.createElement("img");
    img.alt = photo.title;
    img.decoding = "async";
    img.loading = i < 2 ? "eager" : "lazy"; // others load when you scroll near them
    img.onload = () => card.classList.add("loaded");
    img.src = photo.small || photo.file;
    card.append(img);
    card.onclick = () => openViewer(card);
    list.append(card);
    return card;
  });
}

// ask the server for the photo list
async function loadPhotos(requestedPage = 1, append = false, category = chosen) {
  if (loading && append) return;
  const currentRequest = ++requestId;
  loading = true;
  morePhotos.disabled = true;
  const previousScroll = list.scrollLeft;
  try {
    const query = new URLSearchParams({ page: String(requestedPage), limit: "60" });
    if (category !== "all") query.set("category", category);
    const answer = await fetch("/api/photos?" + query);
    if (!answer.ok) throw new Error("server error");
    const result = await answer.json();
    if (currentRequest !== requestId) return;
    if (!Array.isArray(result.photos)) throw new Error("invalid photo response");
    photos = append ? [...photos, ...result.photos] : result.photos;
    page = result.page;
    totalPages = result.totalPages;
    buildCards();
    show(category);
    morePhotos.hidden = page >= totalPages;
    if (append) list.scrollLeft = previousScroll;
  } catch (error) {
    if (currentRequest !== requestId) return;
    if (!append) {
      photos = [];
      page = 1;
      totalPages = 1;
      buildCards();
      show(category);
    }
    empty.hidden = false;
    empty.querySelector("p").textContent = "Photos could not load. Please refresh the page.";
  } finally {
    if (currentRequest === requestId) {
      loading = false;
      morePhotos.disabled = false;
    }
  }
}

morePhotos.onclick = () => loadPhotos(page + 1, true, chosen);

// show only the photos of one category, one below another
function show(category) {
  chosen = category;
  list.classList.toggle("all-strip", category === "all");
  let count = 0;
  photos.forEach((photo, i) => {
    const match = category === "all" || photo.category === category;
    cards[i].hidden = !match;
    if (match) count++;
  });

  list.hidden = count === 0;
  empty.hidden = count > 0;
  arrows.hidden = category !== "all" || count === 0;
  counter.hidden = category !== "all" || count === 0;
  list.scrollLeft = 0;
  morePhotos.hidden = page >= totalPages;
  updatePhotoCounter();
  if (count === 0) {
    empty.querySelector("p").textContent = names[category] + " photos are coming soon.";
    empty.querySelector("a").href = "https://wa.me/919160150042?text=" +
      encodeURIComponent("Hello, please send me " + names[category] + " decoration photos.");
  }
}

function updatePhotoCounter() {
  const visibleCards = cards.filter(card => !card.hidden);
  if (chosen !== "all" || visibleCards.length === 0) return;

  const center = list.getBoundingClientRect().left + list.clientWidth / 2;
  let current = 0;
  let closest = Infinity;
  visibleCards.forEach((card, index) => {
    const distance = Math.abs(card.getBoundingClientRect().left + card.offsetWidth / 2 - center);
    if (distance < closest) { closest = distance; current = index; }
  });
  counter.textContent = (current + 1) + " / " + visibleCards.length;
}

list.addEventListener("scroll", updatePhotoCounter, { passive: true });
document.querySelector("#galleryPrev").onclick = () => list.scrollBy({
  left: -list.clientWidth * .86,
  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
});
document.querySelector("#galleryNext").onclick = () => list.scrollBy({
  left: list.clientWidth * .86,
  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
});
document.querySelectorAll(".cat").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll(".cat").forEach(b => b.setAttribute("aria-pressed", b === button));
    chosen = button.dataset.cat;
    loadPhotos(1, false, chosen);
    // if the customer had scrolled down, go back to the first photo
    section.scrollIntoView({ block: "start", behavior: "auto" });
  };
});

// ---------- full screen photo ----------
const big = viewer.querySelector("img");
const stage = viewer.querySelector(".stage");
const count = viewer.querySelector(".count");
const note = viewer.querySelector(".note");
let open = [];   // photos of the chosen category
let at = 0;      // which one is on screen
let turn = 0;    // rotation in degrees
let noteTimer;

function say(text) {
  note.textContent = text;
  note.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.hidden = true; }, 4000);
}

function applyTurn() {
  const sideways = turn % 180 !== 0;
  big.classList.toggle("turned", turn % 360 !== 0);
  // when sideways, width and height of the screen area swap places
  big.style.width = turn % 360 ? (sideways ? stage.clientHeight : stage.clientWidth) + "px" : "";
  big.style.height = turn % 360 ? (sideways ? stage.clientWidth : stage.clientHeight) + "px" : "";
  big.style.transform = turn % 360 ? "translate(-50%, -50%) rotate(" + turn + "deg)" : "";
}

function showBig() {
  big.src = open[at].file;
  big.alt = open[at].title;
  stage.classList.remove("fill");
  turn = 0;
  applyTurn();
  note.hidden = true;
  count.textContent = (at + 1) + " / " + open.length;
}
function openViewer(card) {
  open = photos.filter((photo, i) => !cards[i].hidden);
  at = open.indexOf(photos[cards.indexOf(card)]);
  viewer.showModal();
  showBig();
}
function move(step) {
  at = (at + step + open.length) % open.length;
  showBig();
}

async function photoFile() {
  const answer = await fetch(open[at].file);
  if (!answer.ok) throw new Error("Photo could not be loaded.");
  const blob = await answer.blob();
  const name = open[at].title.replace(/ /g, "-") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}

// Inside claude.ai the page must ask the viewer app to save the file.
const saver = window.claude && window.claude.use ? window.claude.use("downloads") : null;

viewer.querySelector(".download").onclick = async () => {
  try {
    const file = await photoFile();
    if (saver) {
      const downloads = await saver;
      if (!downloads) return say("Press and hold the photo to save it.");
      await downloads.save({ filename: file.name, data: file });
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
  } catch (error) {
    say("Could not download. Press and hold the photo to save it.");
  }
};

viewer.querySelector(".share").onclick = async () => {
  const text = open[at].title + " - Anil Garfoor Supplier, +91 9160150042";
  try {
    const file = await photoFile();
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text: text });
    } else {
      await navigator.share({ text: text, url: location.href });
    }
  } catch (error) {
    if (error.name === "AbortError") return; // customer closed the share menu
    try {
      await navigator.clipboard.writeText(text + " " + location.href);
      say("Copied. Paste it in WhatsApp to share.");
    } catch (error2) {
      say("Sharing is not available here. Press and hold the photo to share it.");
    }
  }
};

viewer.querySelector(".rotate").onclick = () => {
  stage.classList.remove("fill");
  turn += 90;
  applyTurn();
};

// tap the photo: fill the whole screen, tap again: see the whole photo
big.onclick = () => {
  if (turn % 360 !== 0) return;
  stage.classList.toggle("fill");
  stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
};
viewer.querySelector(".close").onclick = () => viewer.close();
viewer.querySelector(".back").onclick = () => move(-1);
viewer.querySelector(".forward").onclick = () => move(1);
viewer.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") move(-1);
  if (e.key === "ArrowRight") move(1);
});
window.addEventListener("resize", () => { if (viewer.open) applyTurn(); });
let touchX = 0;
stage.addEventListener("touchstart", e => { touchX = e.touches[0].clientX; }, { passive: true });
stage.addEventListener("touchend", e => {
  const distance = e.changedTouches[0].clientX - touchX;
  if (!stage.classList.contains("fill") && Math.abs(distance) > 50) move(distance < 0 ? 1 : -1);
});
loadPhotos(1, false, "all");
