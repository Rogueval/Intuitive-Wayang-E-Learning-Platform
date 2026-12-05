/* ==========================================================================
   Pancasila Jaya – komponen bersama untuk SEMUA halaman
   (sprite ikon SVG, header/menu, footer, dropdown, pencarian).
   ========================================================================== */
(function () {
  var SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<radialGradient id="sun"><stop offset="0" stop-color="#ffd58c" stop-opacity=".95"/><stop offset="1" stop-color="#ffd58c" stop-opacity="0"/></radialGradient>
<radialGradient id="kel"><stop offset="0" stop-color="#ffc766"/><stop offset="1" stop-color="#7a3a12"/></radialGradient>
<symbol id="garuda" viewBox="0 0 100 100"><path d="M50 14c-4 0-7 4-6 8L26 15C18 13 9 17 3 26c8-2 14-1 20 3-6 0-12 3-16 9 8-3 15-2 21 2l15 6v22h12V46l15-6c6-4 13-5 21-2-4-6-10-9-16-9 6-4 12-5 20-3-6-9-15-13-23-11l-18 7c1-4-2-8-6-8z" fill="currentColor"/><path d="M38 50h24v24q-12 9-24 0z" fill="#b0121b"/><path d="M38 62h24v6H38z" fill="#fff"/></symbol>
<symbol id="awan" viewBox="0 0 120 80"><path d="M2 76C2 44 30 30 50 42C64 50 58 66 46 64C36 62 38 50 48 52M20 76C20 56 38 50 50 58M40 32C50 8 84 6 98 26C108 40 96 54 84 48C76 44 80 34 88 36M70 14C74 4 96 2 110 12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></symbol>
<symbol id="stupa" viewBox="0 0 30 50"><path d="M15 0l2 8c9 4 11 14 11 24v5H2v-5c0-10 2-20 11-24z" fill="#1a0c06"/></symbol>
<symbol id="gun" viewBox="0 0 60 100"><path d="M30 2C38 25 56 40 56 68c0 20-12 30-26 30S4 88 4 68C4 40 22 25 30 2z" fill="#1a0e08" stroke="#e0ac4c" stroke-width="2.5"/><path d="M30 20c4 18 16 28 16 48 0 14-8 22-16 22S14 82 14 68c0-20 12-30 16-48zM30 40v50M30 56l-10 10M30 56l10 10" fill="none" stroke="#e0ac4c" stroke-width="1.5"/></symbol>
</defs></svg>`;

  var FOOTER = `<footer>
  <div class="in">
    <a class="brand" href="index.html"><svg style="width:38px;height:38px"><use href="#garuda"/></svg><span><b style="font-size:17px">Pancasila Jaya</b><small>Dalam Budaya, Untuk Indonesia</small></span></a>
    <nav aria-label="Menu footer">
      <a href="index.html">Beranda</a><a href="tentang.html">Tentang</a><a href="galeri.html">Galeri</a><a href="artikel.html">Artikel</a><a href="kontak.html">Kontak</a>
    </nav>
    <div class="soc">
      <a href="kontak.html" aria-label="YouTube"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="16" r="14"/><path d="M13 11l8 5-8 5z" fill="currentColor"/></svg></a>
      <a href="kontak.html" aria-label="Instagram"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="16" r="14"/><rect x="9" y="9" width="14" height="14" rx="4"/><circle cx="16" cy="16" r="3.5"/></svg></a>
      <a href="kontak.html" aria-label="Facebook"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M17.5 26V17h3l.5-3.5h-3.5v-2c0-1 .4-1.7 1.8-1.7H21V6.7c-.4 0-1.4-.2-2.7-.2-2.7 0-4.3 1.6-4.3 4.4v2.6h-3V17h3v9z" fill="#1b0f0a"/></svg></a>
      <a href="kontak.html" aria-label="Situs web"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="16" r="14"/><ellipse cx="16" cy="16" rx="6" ry="14"/><path d="M2 16h28"/></svg></a>
    </div>
    <em>Pancasila, Budaya Kita, Masa Depan Kita</em>
  </div>
</footer>`;

  var PAGES = {
    beranda: ["index.html", "Beranda"],
    tentang: ["tentang.html", "Tentang Pancasila"],
    wayang: ["wayang.html", "Wayang"],
    "wayang-ar": ["wayang-ar.html", "Wayang AR"],
    galeri: ["galeri.html", "Galeri"],
    artikel: ["artikel.html", "Artikel"],
    kontak: ["kontak.html", "Kontak"]
  };

  var cur = document.body.dataset.page || "beranda";

  function link(key, label) {
    var isCurrent = cur === key;
    return '<a href="' + PAGES[key][0] + '"' +
      (isCurrent ? ' class="on" aria-current="page"' : '') + ">" +
      (label || PAGES[key][1]) + "</a>";
  }

  var HEADER =
    '<header><div class="bar">' +
    '<a class="brand" href="index.html"><svg><use href="#garuda"/></svg><span><b>Pancasila Jaya</b><small>Dalam Budaya, Untuk Indonesia</small></span></a>' +
    '<button id="burger" aria-label="Buka menu" aria-expanded="false">☰</button>' +
    '<nav id="nav" aria-label="Menu utama">' +
    link("beranda") + link("tentang") +
    '<div class="dd' + (cur === "wayang" || cur === "wayang-ar" ? " on" : "") + '" id="dd">' +
    '<button aria-haspopup="true" aria-expanded="false">Wayang &amp; Pancasila ▾</button>' +
    '<div class="menu">' + link("wayang") + link("wayang-ar") + "</div></div>" +
    link("galeri") + link("artikel") + link("kontak") +
    '<form id="sf"><input id="q" type="search" placeholder="Cari di sini…" aria-label="Cari halaman"></form>' +
    "</nav></div></header>";

  document.body.insertAdjacentHTML("afterbegin", SPRITE);

  var header = document.getElementById("site-header");
  if (header) header.outerHTML = HEADER;

  var footer = document.getElementById("site-footer");
  if (footer) footer.outerHTML = FOOTER;

  var nav = document.getElementById("nav");
  var burger = document.getElementById("burger");
  var dropdown = document.getElementById("dd");
  var searchForm = document.getElementById("sf");

  if (nav && burger) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", open);
    });
  }

  if (dropdown) {
    var dropdownButton = dropdown.querySelector("button");
    dropdownButton.addEventListener("click", function (event) {
      var open = dropdown.classList.toggle("open");
      event.currentTarget.setAttribute("aria-expanded", open);
    });

    document.addEventListener("click", function (event) {
      if (!dropdown.contains(event.target)) dropdown.classList.remove("open");
    });
  }

  if (searchForm) {
    searchForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var input = document.getElementById("q");
      var term = input.value.trim().toLowerCase();

      if (!term) return;

      var hit = null;
      if (term.indexOf("pancasila") > -1) hit = "tentang";

      Object.keys(PAGES).forEach(function (key) {
        if (!hit && PAGES[key][1].toLowerCase().indexOf(term) > -1) hit = key;
      });

      if (hit) {
        window.location.href = PAGES[hit][0];
      } else {
        input.value = "";
        input.placeholder = "Tidak ditemukan";
      }
    });
  }
})();
