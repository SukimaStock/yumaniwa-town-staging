(() => {
  "use strict";
  const q = selector => document.querySelector(selector);
  const all = selector => document.querySelectorAll(selector);
  const frame = q(".frame");
  const days = all("[data-hour]");
  let month = 12;
  let hour = "3";
  function showSquare() {
    const july = month === 7;
    const image = q('.card[data-id="' + (july ? 1 : hour) + '"] img');
    q(".pano > img").src = image.src;
    q(".pano > img").alt = image.alt;
    frame.classList.toggle("old", july);
    q(".caption output").textContent = july ? "Station · July" : "Station · December";
    q(".caption button").textContent = july ? "See December ↻" : "See July ↻";
    days.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.hour === hour)));
  }
  days.forEach(b => b.onclick = () => {
    hour = b.dataset.hour;
    showSquare();
  });
  all("[data-flip]").forEach(b => b.onclick = () => {
    month = month === 7 ? 12 : 7;
    showSquare();
    frame.classList.remove("flip");
    void frame.offsetWidth;
    frame.classList.add("flip");
    q(".caption button").focus({preventScroll: true});
  });
  all(".news details").forEach(d => d.ontoggle = () => {
    d.querySelector("summary span").textContent = d.open ? "Close release" : "Read release";
  });
  function openStory() {
    if (!/^#release-[ABC]$/.test(location.hash)) return;
    const article = document.getElementById(location.hash.slice(1));
    article.querySelector("details").open = true;
    article.scrollIntoView();
  }
  window.addEventListener("hashchange",openStory);
  openStory();
  const tabs = all("[data-group]");
  tabs.forEach(tab => tab.onclick = () => {
    tabs.forEach(b => b.setAttribute("aria-pressed", String(b === tab)));
    const group = tab.dataset.group;
    all(".card").forEach(card => {
      card.hidden = group !== "0" && card.dataset.section !== group;
    });
  });
  const dialog = q("dialog");
  const asset = q("#asset");
  q("dialog button").onclick = () => dialog.close();
  dialog.onclose = () => asset.replaceChildren();
  all(".card").forEach(card => {
    card.querySelector("button").onclick = () => {
      const video = ["19","22"].includes(card.dataset.id);
      const el = document.createElement(video ? "video" : "img");
      el.src = card.querySelector(".save").href;
      if (video) {
        el.controls = true;
        el.playsInline = true;
        el.poster = card.querySelector("img").src;
      } else el.alt = card.querySelector("img").alt;
      q("#preview-title").textContent = card.querySelector("h3").textContent;
      asset.replaceChildren(el, card.querySelector("p").cloneNode(true));
      card.querySelectorAll(".save").forEach(link => asset.append(link.cloneNode(true)));
      dialog.showModal();
      dialog.scrollTop = 0;
    };
  });
  document.addEventListener("click", event => {
    const link = event.target.closest("a[download]");
    if (link) window.trackYumaniwaEvent?.("Press Download", {file: link.download});
  });
  const params = new URLSearchParams(location.search);
  const walk = new URL(q("#walk").href);
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    if (params.get(key)) walk.searchParams.set(key, params.get(key));
  }
  q("#walk").href = walk.href;
})();
