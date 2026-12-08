/* ==========================================================================
   Forum E-Learning Wayang – komponen bersama untuk SEMUA halaman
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
    <a class="brand" href="index.html"><svg style="width:38px;height:38px"><use href="#garuda"/></svg><span><b style="font-size:17px">Forum E-Learning Wayang</b><small>Dalam Budaya, Untuk Indonesia</small></span></a>
    <nav aria-label="Menu footer">
      <a href="index.html">Beranda</a>
    </nav>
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
    '<a class="brand" href="index.html"><svg><use href="#garuda"/></svg><span><b>Forum E-Learning Wayang</b><small>Dalam Budaya, Untuk Indonesia</small></span></a>' +
    '<button id="burger" aria-label="Buka menu" aria-expanded="false">☰</button>' +
    '<nav id="nav" aria-label="Menu utama">' +
    link("beranda") +
    link("artikel") +
    '<div class="dd' + (cur === "wayang" || cur === "wayang-ar" ? " on" : "") + '" id="dd">' +
    '<button aria-haspopup="true" aria-expanded="false">Wayang &amp; Pancasila ▾</button>' +
    '<div class="menu">' + link("wayang") + link("wayang-ar") + "</div></div>" +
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
    var input = document.getElementById("q");
    var searchAliases = {
      beranda: ["beranda", "beranda utama", "home", "utama", "forum e-learning wayang"],
      tentang: ["tentang", "pancasila", "nilai pancasila", "sejarah pancasila"],
      wayang: ["wayang", "wayang kulit", "pandawa", "mahabharata", "sejarah wayang", "tokoh wayang"],
      "wayang-ar": ["wayang ar", "ar", "augmented reality", "realitas tertambah", "kamera", "try ar", "coba ar"],
      galeri: ["galeri", "foto", "gambar", "koleksi"],
      artikel: ["artikel", "tulisan", "bacaan", "berita"],
      kontak: ["kontak", "hubungi", "kontak kami", "alamat", "pesan"]
    };

    function findPage(term) {
      var normalized = term.toLowerCase().trim()
        .replace(/[^a-z0-9\s-]/g, " ")
        .replace(/\s+/g, " ");

      if (!normalized) return null;

      var keys = Object.keys(PAGES);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var candidates = [PAGES[key][0], PAGES[key][1], key].concat(searchAliases[key] || []);
        for (var j = 0; j < candidates.length; j++) {
          var candidate = candidates[j].toLowerCase();
          if (candidate.indexOf(normalized) !== -1 || normalized.indexOf(candidate) !== -1) return key;
        }
      }

      return null;
    }

    searchForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var hit = findPage(input.value);

      if (hit) {
        window.location.href = PAGES[hit][0];
      } else {
        input.value = "";
        input.placeholder = "Tidak ditemukan";
      }
    });

    input.addEventListener("input", function () {
      if (input.placeholder === "Tidak ditemukan") input.placeholder = "Cari di sini…";
    });
  }
   
  window.showWelcomeToast = function (name, isGuest) {
    var existing = document.querySelector(".welcome-overlay");
    if (existing) existing.remove();

    var hour = new Date().getHours();
    var greeting = hour >= 5 && hour < 11
      ? "Selamat pagi"
      : hour >= 11 && hour < 15
        ? "Selamat siang"
        : hour >= 15 && hour < 18
          ? "Selamat sore"
          : "Selamat malam";

    var overlay = document.createElement("div");
    overlay.className = "welcome-overlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = '<div class="welcome-backdrop"></div><section class="welcome-card"><div class="welcome-emblem" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29"/><path d="M32 13c-7 11-15 18-15 29a15 15 0 0 0 30 0c0-11-8-18-15-29z"/><path d="M25 42c2 5 6 7 11 6"/></svg></div><p class="welcome-kicker">Forum E-Learning Wayang</p><h2 class="welcome-title"></h2><p class="welcome-subtitle"></p><span class="welcome-rule" aria-hidden="true"></span></section>';

    var title = overlay.querySelector(".welcome-title");
    var subtitle = overlay.querySelector(".welcome-subtitle");
    title.textContent = isGuest ? greeting : `${greeting}, ${String(name || "Pengguna").trim()}`;
    subtitle.textContent = isGuest
      ? "Selamat datang di ruang belajar dan berbagi budaya wayang."
      : "Senang melihat Anda kembali di forum.";

    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("show"); });

    var closeTimer = setTimeout(function () {
      overlay.classList.remove("show");
      setTimeout(function () { overlay.remove(); }, 500);
    }, 3600);

    overlay.addEventListener("click", function () {
      clearTimeout(closeTimer);
      overlay.classList.remove("show");
      setTimeout(function () { overlay.remove(); }, 500);
    }, { once: true });
  };

  var configScript = document.createElement("script");
  configScript.src = "js/supabase-config.js";
  configScript.onload = function () {
    var authScript = document.createElement("script");
    authScript.src = "js/auth.js";
    document.body.appendChild(authScript);
  };
  document.body.appendChild(configScript);
})();
