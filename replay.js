// Interactive playback for the hero teaser, full 12-step rollout, overview film, figure zoom, and BibTeX copy.
function start(video) {
  video.play().catch(() => {});
}

const downloads = new WeakMap();
async function enableSeeking(video) {
  if (video.readyState < 1) {
    video.preload = "auto";
    await new Promise(resolve => video.addEventListener("loadedmetadata", resolve, {once: true}));
  }
  if (!/^https?:/.test(video.currentSrc) || (video.seekable.length && video.seekable.end(0) > 0)) return;
  if (!downloads.has(video)) {
    downloads.set(video, fetch(video.currentSrc, {cache: "no-store"}).then(async response => {
      if (!response.ok) throw new Error(response.statusText);
      video.src = URL.createObjectURL(await response.blob());
      await new Promise(resolve => video.addEventListener("loadedmetadata", resolve, {once: true}));
    }));
  }
  await downloads.get(video);
}

function connectLinks(links, video, play) {
  for (const link of links) {
    link.addEventListener("click", async event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || video.error) return;
      event.preventDefault();
      video.pause();
      try {
        await enableSeeking(video);
      } catch {
        downloads.delete(video);
      }
      video.currentTime = Number(link.hash.slice(3));
      if (play) {
        if (video.getBoundingClientRect().top < 0 || video.getBoundingClientRect().bottom > innerHeight) {
          video.scrollIntoView({block: "center"});
        }
        start(video);
      }
    });
  }
}

function showInterface(teaser) {
  const clip = teaser.querySelector("video");
  const phrases = [...teaser.querySelectorAll("[data-phrase]")];
  const toggle = teaser.querySelector("button");
  const targetLabel = teaser.querySelector(".labels span:last-child");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function selectPhrase(time) {
    let index = 0;
    for (let i = 1; i < phrases.length; ++i) {
      if (time >= Number(phrases[i].dataset.start)) index = i;
    }
    if (phrases[index].hasAttribute("aria-current")) return;
    for (const phrase of phrases) phrase.removeAttribute("aria-current");
    phrases[index].setAttribute("aria-current", "true");
    targetLabel.textContent = index % 2 ? "Grounding map (place)" : "Grounding map (pick)";
  }

  function updateFrame(_, frame) {
    selectPhrase(frame.mediaTime);
    clip.requestVideoFrameCallback(updateFrame);
  }

  function togglePlayback() {
    if (clip.paused) start(clip);
    else clip.pause();
  }

  connectLinks(phrases, clip, false);
  teaser.querySelector(".synced").hidden = false;
  clip.addEventListener("loadedmetadata", () => selectPhrase(clip.currentTime));
  clip.addEventListener("seeked", () => selectPhrase(clip.currentTime));
  if ("requestVideoFrameCallback" in clip) clip.requestVideoFrameCallback(updateFrame);
  else clip.addEventListener("timeupdate", () => selectPhrase(clip.currentTime));
  selectPhrase(clip.currentTime);

  clip.controls = false;
  clip.addEventListener("click", togglePlayback);
  toggle.addEventListener("click", togglePlayback);
  clip.addEventListener("play", () => { toggle.textContent = "Pause"; });
  clip.addEventListener("pause", () => { toggle.textContent = "Play"; });
  toggle.hidden = false;

  let resume = !reducedMotion.matches;
  teaser.addEventListener("click", () => { resume = false; });
  clip.addEventListener("play", () => film?.pause());
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      resume = false;
      clip.pause();
    }
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1].intersectionRatio >= 0.5;
      if (!visible && !clip.paused) {
        resume = !reducedMotion.matches;
        clip.pause();
      } else if (visible && resume && (!film || film.paused)) {
        resume = false;
        start(clip);
      }
    }, {threshold: 0.5}).observe(clip);
  } else if (resume) start(clip);
}

function connectRolloutExplorer(box) {
  const clip = box.querySelector("#rollout12");
  const pills = [...box.querySelectorAll(".step-pills a")];
  if (!clip || !pills.length) return;

  function highlight(time) {
    let idx = 0;
    for (let i = 1; i < pills.length; ++i) {
      if (time >= Number(pills[i].dataset.start)) idx = i;
    }
    if (pills[idx].getAttribute("aria-current") === "true") return;
    for (const pill of pills) pill.removeAttribute("aria-current");
    pills[idx].setAttribute("aria-current", "true");
  }

  connectLinks(pills, clip, true);
  clip.addEventListener("timeupdate", () => highlight(clip.currentTime));
  clip.addEventListener("seeked", () => highlight(clip.currentTime));
  clip.addEventListener("play", () => {
    film?.pause();
    teaser?.querySelector("video")?.pause();
  });
  highlight(0);
}

const teaser = document.querySelector(".teaser");
const film = document.querySelector("#video video");
const rolloutBox = document.querySelector(".rollout-box");
if (teaser) showInterface(teaser);
if (rolloutBox) connectRolloutExplorer(rolloutBox);

if (film) {
  const watch = document.querySelector(".watch");
  if (watch) {
    film.controls = false;
    watch.hidden = false;
    function showDuration() {
      if (!Number.isFinite(film.duration)) return;
      const seconds = Math.round(film.duration);
      watch.querySelector(".duration").textContent =
        Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    }
    film.addEventListener("loadedmetadata", showDuration);
    showDuration();
    watch.addEventListener("click", () => start(film));
    film.addEventListener("play", () => {
      film.controls = true;
      watch.hidden = true;
      teaser?.querySelector("video")?.pause();
      rolloutBox?.querySelector("video")?.pause();
    });
  }
  connectLinks(document.querySelectorAll(".chapters a"), film, true);
}

function figureViewer(viewer) {
  const view = viewer.querySelector(".figure-view");
  const magnify = viewer.querySelector(".magnify");
  function zoom(enlarged) {
    view.classList.toggle("enlarged", enlarged);
    magnify.textContent = enlarged ? "Fit width" : "Zoom in";
    view.scrollTo(0, 0);
  }
  function toggleZoom() { zoom(!view.classList.contains("enlarged")); }
  magnify.addEventListener("click", toggleZoom);
  view.addEventListener("click", toggleZoom);
  viewer.addEventListener("click", event => {
    if (event.target === viewer) viewer.close();
  });
  for (const link of document.querySelectorAll("a.plate")) {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const caption = link.closest("figure").querySelector("figcaption strong");
      const sourceLink = link.closest("figure").querySelector("figcaption a");
      viewer.querySelector("#figure-title").textContent = (caption ? caption.textContent : "Figure").replace(/\.$/, "");
      viewer.querySelector(".source").href = sourceLink ? sourceLink.href : "paper.pdf";
      const panel = document.createElement("div");
      panel.className = link.className;
      const drawing = link.querySelector("img").cloneNode();
      drawing.loading = "eager";
      panel.append(drawing);
      view.replaceChildren(panel);
      viewer.showModal();
      zoom(innerWidth < 960);
    });
  }
}
const viewer = document.querySelector("#viewer");
if (viewer?.showModal) figureViewer(viewer);

const copyBtn = document.querySelector("#copy-bib");
if (copyBtn) {
  copyBtn.addEventListener("click", async () => {
    const code = document.querySelector("#bib-code")?.textContent || "";
    try {
      await navigator.clipboard.writeText(code);
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
    } catch {
      copyBtn.textContent = "Select text";
    }
  });
}
