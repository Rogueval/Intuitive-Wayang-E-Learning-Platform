(function () {
  const config = window.SUPABASE_CONFIG || {};
  let slideIndex = 0;
  let timer = null;

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char]));
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  }

  function startSlider() {
    clearInterval(timer);
    timer = setInterval(() => {
      const slides = document.querySelectorAll(".home-forum-slide");
      if (slides.length < 2) return;
      slides[slideIndex].hidden = true;
      slideIndex = (slideIndex + 1) % slides.length;
      slides[slideIndex].hidden = false;
      updateDots();
    }, 5500);
  }

  function updateDots() {
    document.querySelectorAll(".home-forum-dot").forEach((dot, index) => {
      dot.classList.toggle("active", index === slideIndex);
    });
  }

  async function loadActivityCount() {
    const count = document.getElementById("home-active-count");
    if (!count || !config.url || !config.anonKey) return;

    try {
      const response = await fetch(`${config.url.replace(/\/$/, "")}/rest/v1/rpc/get_recent_active_member_count`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${config.anonKey}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || result.error || "Gagal memuat aktivitas komunitas.");

      const activeMembers = Number(result);
      if (!Number.isSafeInteger(activeMembers) || activeMembers < 0) {
        throw new Error("Respons jumlah anggota aktif tidak valid.");
      }
      count.textContent = new Intl.NumberFormat("id-ID").format(activeMembers);
    } catch (error) {
      console.warn("Aktivitas komunitas belum dapat dimuat.", error);
      count.textContent = "—";
      count.title = "Statistik aktivitas belum tersedia.";
    }
  }

  async function initialize() {
    const container = document.getElementById("home-forum-slides");
    if (!container || !config.url || !config.anonKey) return;

    try {
      const query = new URLSearchParams({
        select: "id,title,topic,content,created_at,image_url,edited_at,edit_count,user_id,profiles(full_name,avatar_url,is_verified)",
        order: "created_at.desc",
        limit: "8"
      });
      const response = await fetch(`${config.url.replace(/\/$/, "")}/rest/v1/posts?${query}`, {
        headers: { apikey: config.anonKey }
      });
      const data = await response.json();

      if (!response.ok) throw new Error(data.message || data.error || "Gagal memuat artikel komunitas.");
      if (!data?.length) {
        container.innerHTML = `<p class="forum-empty-comment">Belum ada artikel komunitas.</p>`;
        return;
      }

      container.innerHTML = data.map((post, index) => {
        const profile = post.profiles || {};
        const name = profile.full_name || "Pengguna";
        const avatar = profile.avatar_url
          ? `<img class="home-forum-avatar" src="${escapeHtml(profile.avatar_url)}" alt="${escapeHtml(name)}">`
          : `<span class="home-forum-avatar home-forum-avatar-text">${escapeHtml(name.charAt(0).toUpperCase())}</span>`;
        const edited = post.edit_count > 0 ? '<span class="home-forum-edited">Diedit</span>' : "";

        return `<article class="home-forum-slide" ${index === 0 ? "" : 'hidden'}>
          ${post.image_url ? `<img class="home-forum-image" src="${escapeHtml(post.image_url)}" alt="${escapeHtml(post.title)}">` : `<div class="home-forum-image-placeholder"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36" fill="#e0ac4c"/><path d="M38 20c8 10 18 20 18 34 0 8-7 14-16 14S24 62 24 54c0-14 10-24 14-34z" fill="#24150b"/></svg></div>`}
          <div class="home-forum-slide-content">
            <span class="home-forum-topic">${escapeHtml(post.topic)}</span>
            <h3>${escapeHtml(post.title)}</h3>
            <p>${escapeHtml(post.content).slice(0, 180)}${post.content.length > 180 ? "…" : ""}</p>
            <div class="home-forum-author">
              ${avatar}
              <div><strong>${escapeHtml(name)}${profile.is_verified ? ' <span class="verified-badge forum-badge" title="Akun terverifikasi">✓</span>' : ""}</strong><small>${formatDate(post.created_at)} ${edited}</small></div>
            </div>
            <a href="artikel.html?post=${post.id}">Baca diskusi</a>
          </div>
        </article>`;
      }).join("") + `<div class="home-forum-dots">${data.map((_, index) => `<button type="button" class="home-forum-dot${index === 0 ? " active" : ""}" data-slide="${index}" aria-label="Artikel ${index + 1}"></button>`).join("")}</div>`;

      container.querySelectorAll(".home-forum-image").forEach((image) => {
        image.addEventListener("error", () => {
          const fallback = document.createElement("div");
          fallback.className = "home-forum-image-placeholder post-image-unavailable";
          fallback.textContent = "Gambar tidak dapat dimuat";
          image.replaceWith(fallback);
        }, { once: true });
      });

      document.querySelectorAll(".home-forum-dot").forEach((dot) => {
        dot.addEventListener("click", () => {
          document.querySelectorAll(".home-forum-slide").forEach((slide, index) => slide.hidden = index !== Number(dot.dataset.slide));
          slideIndex = Number(dot.dataset.slide);
          updateDots();
          startSlider();
        });
      });

      startSlider();
    } catch (error) {
      container.innerHTML = `<p class="forum-empty-comment">Belum dapat memuat artikel komunitas.</p>`;
    }
  }

  initialize();
  loadActivityCount();
})();
