(function () {
  const config = window.SUPABASE_CONFIG || {};
  let supabase = null;
  let session = null;

  function loadSupabase() {
    return new Promise((resolve, reject) => {
      if (window.supabase) return resolve(window.supabase);
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      script.onload = () => resolve(window.supabase);
      script.onerror = () => reject(new Error("Layanan Supabase tidak dapat dimuat."));
      document.head.appendChild(script);
    });
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char]));
  }

  async function initialize() {
    if (!config.url || !config.anonKey) {
      document.getElementById("profile-name").textContent = "Konfigurasi belum tersedia";
      return;
    }

    try {
      const client = await loadSupabase();
      supabase = client.createClient(config.url, config.anonKey);
      const { data } = await supabase.auth.getSession();
      session = data.session;

      if (!session) {
        document.getElementById("profile-name").textContent = "Silakan masuk";
        document.getElementById("profile-email").textContent = "Anda harus login untuk melihat profil.";
        document.getElementById("profile-form").hidden = true;
        return;
      }

      await loadProfile();
      await loadPosts();

      document.getElementById("profile-form").addEventListener("submit", saveProfile);
      document.getElementById("avatar-input").addEventListener("change", uploadAvatar);
      document.getElementById("refresh-last-visitor").addEventListener("click", loadLastVisitor);
    } catch (error) {
      document.getElementById("profile-name").textContent = "Gagal memuat profil";
      document.getElementById("profile-message").textContent = error.message;
    }
  }

  async function loadProfile() {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name,avatar_url,is_verified,debug_access,is_developer")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) throw error;

    const name = data?.full_name || session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Pengguna";
    document.getElementById("profile-name").textContent = name;
    document.getElementById("profile-name-input").value = name;
    document.getElementById("profile-email").textContent = session.user.email || "Email tidak tersedia";

    const heading = document.querySelector(".profile-heading");
    heading.querySelector(".profile-badges")?.remove();
    const badges = document.createElement("div");
    badges.className = "profile-badges";
    if (data?.is_verified) badges.insertAdjacentHTML("beforeend", '<span class="verified-badge" title="Akun terverifikasi">✓ Terverifikasi</span>');
    if (data?.debug_access) badges.insertAdjacentHTML("beforeend", '<span class="debug-badge" title="Akses debug">⚙ Debug</span>');
    if (data?.is_developer) badges.insertAdjacentHTML("beforeend", '<span class="developer-badge" title="Developer">Developer</span>');
    heading.appendChild(badges);

    const developerPanel = document.getElementById("developer-panel");
    developerPanel.hidden = data?.is_developer !== true;
    if (!developerPanel.hidden) {
      const roleForm = document.getElementById("role-form");
      if (!roleForm.dataset.bound) {
        roleForm.addEventListener("submit", saveMemberRoles);
        roleForm.dataset.bound = "true";
      }
      await loadLastVisitor();
    }

    const fallback = document.getElementById("profile-avatar-fallback");
    fallback.textContent = name.charAt(0).toUpperCase();

    if (data?.avatar_url) {
      const image = document.getElementById("profile-avatar");
      image.src = data.avatar_url;
      image.hidden = false;
      fallback.hidden = true;
    }
  }

  async function loadLastVisitor() {
    const container = document.getElementById("last-visitor");
    if (!container || !supabase) return;
    container.textContent = "Memuat aktivitas…";

    const { data, error } = await supabase.rpc("get_last_site_access");
    if (error) {
      container.textContent = `Tidak dapat memuat aktivitas: ${error.message}`;
      return;
    }

    const visitor = data?.[0];
    if (!visitor) {
      container.textContent = "Belum ada pengunjung lain yang masuk. Aktivitas mencatat akun yang login saja.";
      return;
    }

    const row = document.createElement("div");
    row.className = "last-visitor-card";

    if (visitor.avatar_url) {
      const avatar = document.createElement("img");
      avatar.className = "last-visitor-avatar";
      avatar.src = visitor.avatar_url;
      avatar.alt = `Foto profil ${visitor.username || "pengguna"}`;
      avatar.onerror = () => {
        avatar.replaceWith(makeAvatarFallback(visitor.username));
      };
      row.appendChild(avatar);
    } else {
      row.appendChild(makeAvatarFallback(visitor.username));
    }

    const identity = document.createElement("div");
    identity.className = "last-visitor-identity";
    const username = document.createElement("strong");
    username.textContent = visitor.username || "Pengguna";
    identity.appendChild(username);

    const badges = document.createElement("div");
    badges.className = "last-visitor-badges";
    if (visitor.is_verified) badges.insertAdjacentHTML("beforeend", '<span class="verified-badge" title="Akun terverifikasi">✓ Terverifikasi</span>');
    if (visitor.debug_access) badges.insertAdjacentHTML("beforeend", '<span class="debug-badge" title="Akses debug">⚙ Debug</span>');
    identity.appendChild(badges);

    const accessedAt = document.createElement("time");
    accessedAt.dateTime = visitor.last_seen_at;
    accessedAt.textContent = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(visitor.last_seen_at));
    identity.appendChild(accessedAt);
    row.appendChild(identity);

    container.replaceChildren(row);
  }

  function makeAvatarFallback(name) {
    const fallback = document.createElement("span");
    fallback.className = "last-visitor-avatar last-visitor-avatar-fallback";
    fallback.textContent = (name || "P").charAt(0).toUpperCase();
    return fallback;
  }

  async function saveProfile(event) {
    event.preventDefault();
    const name = document.getElementById("profile-name-input").value.trim();
    const message = document.getElementById("profile-message");

    const { error } = await supabase
      .from("profiles")
      .upsert({ id: session.user.id, full_name: name, updated_at: new Date().toISOString() }, { onConflict: "id" });

    if (error) {
      message.textContent = error.message;
      return;
    }

    await supabase.auth.updateUser({ data: { full_name: name } });
    message.textContent = "Profil berhasil diperbarui.";
    await loadProfile();
  }

  async function uploadAvatar(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      document.getElementById("profile-message").textContent = "Ukuran foto maksimal 3 MB.";
      return;
    }

    const message = document.getElementById("profile-message");
    message.textContent = "Mengunggah foto profil…";

    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${session.user.id}/avatar.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, cacheControl: "3600", contentType: file.type });

    if (uploadError) {
      message.textContent = uploadError.message;
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const avatarUrl = `${data.publicUrl}?t=${Date.now()}`;

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert({ id: session.user.id, avatar_url: avatarUrl, updated_at: new Date().toISOString() }, { onConflict: "id" });

    if (profileError) {
      message.textContent = profileError.message;
      return;
    }

    message.textContent = "Foto profil berhasil diperbarui.";
    await loadProfile();
  }

  async function saveMemberRoles(event) {
    event.preventDefault();
    const name = document.getElementById("role-name").value.trim();
    const message = document.getElementById("role-message");

    const { data: target, error: lookupError } = await supabase
      .from("profiles")
      .select("id")
      .eq("full_name", name)
      .maybeSingle();

    if (lookupError) {
      message.textContent = lookupError.message;
      return;
    }
    if (!target) {
      message.textContent = "Nama pengguna tidak ditemukan.";
      return;
    }

    const verified = document.getElementById("role-verified").checked;
    const debugAccess = document.getElementById("role-debug").checked;
    const { error } = await supabase.rpc("set_member_roles", {
      target_user_id: target.id,
      target_verified: verified,
      target_debug_access: debugAccess
    });

    message.textContent = error ? error.message : `Akses untuk ${name} berhasil diperbarui.`;
  }

  async function loadPosts() {
    const { data, error } = await supabase
      .from("posts")
      .select("id,title,topic,content,created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false });

    const container = document.getElementById("profile-post-list");
    if (error) {
      container.innerHTML = `<p class="forum-empty-comment">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      container.innerHTML = `<p class="forum-empty-comment">Anda belum menerbitkan artikel.</p>`;
      return;
    }

    container.innerHTML = data.map((post) => `<article class="profile-post"><span>${escapeHtml(post.topic)}</span><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.content).slice(0, 180)}${post.content.length > 180 ? "…" : ""}</p><a href="artikel.html?post=${post.id}">Lihat diskusi</a></article>`).join("");
  }

  initialize();
})();
