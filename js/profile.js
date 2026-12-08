(function () {
  const config = window.SUPABASE_CONFIG || {};
  let supabase = null;
  let session = null;
  let profileId = null;
  let isOwner = false;
  let profileDisplayName = "Pengguna";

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
    const profileName = document.getElementById("profile-name");
    if (!config.url || !config.anonKey) {
      if (profileName) profileName.textContent = "Konfigurasi belum tersedia";
      return;
    }

    try {
      if (window.wayangSupabaseReady) supabase = await window.wayangSupabaseReady;
      if (!supabase) {
        const client = await loadSupabase();
        supabase = client.createClient(config.url, config.anonKey);
      }
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      session = data.session;
      const requestedProfileId = new URLSearchParams(window.location.search).get("id");
      profileId = requestedProfileId || session?.user?.id || null;

      if (!profileId) {
        if (profileName) profileName.textContent = "Silakan masuk";
        const profileEmail = document.getElementById("profile-email");
        if (profileEmail) profileEmail.textContent = "Anda harus login untuk melihat profil.";
        const profileForm = document.getElementById("profile-form");
        if (profileForm) profileForm.hidden = true;
        const postList = document.getElementById("profile-post-list");
        if (postList) postList.textContent = "Masuk untuk melihat artikel yang Anda publikasikan.";
        const privateDetails = document.getElementById("profile-about");
        if (privateDetails) privateDetails.textContent = "Masuk untuk melihat perkenalan Anda.";
        return;
      }

      isOwner = session?.user?.id === profileId;
      await loadProfile();
      await loadProfileLevel();
      await loadPrivateDetails();
      await loadPosts();

      if (isOwner) {
        document.getElementById("profile-form")?.addEventListener("submit", saveProfile);
        document.getElementById("private-details-form")?.addEventListener("submit", savePrivateDetails);
        document.getElementById("avatar-input")?.addEventListener("change", uploadAvatar);
      } else {
        await loadMemberRelationship();
      }
    } catch (error) {
      if (profileName) profileName.textContent = "Gagal memuat profil";
      const message = document.getElementById("profile-message");
      if (message) message.textContent = error.message;
      const postList = document.getElementById("profile-post-list");
      if (postList) postList.textContent = error.message;
      console.error("Gagal memuat profil anggota.", error);
    }
  }

  async function loadProfile() {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name,avatar_url,is_verified")
      .eq("id", profileId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error("Profil anggota tidak ditemukan.");

    const name = data.full_name || (isOwner && session.user.user_metadata?.full_name) || "Pengguna";
    profileDisplayName = name;
    document.title = `${name} – Profil Forum E-Learning Wayang`;
    const profileName = document.getElementById("profile-name");
    if (profileName) profileName.textContent = name;
    const profileNameInput = document.getElementById("profile-name-input");
    if (profileNameInput && isOwner) profileNameInput.value = name;
    const profileEmail = document.getElementById("profile-email");
    if (profileEmail) {
      profileEmail.hidden = !isOwner;
      profileEmail.textContent = isOwner ? session.user.email || "Email tidak tersedia" : "";
    }
    const profileForm = document.getElementById("profile-form");
    if (profileForm) profileForm.hidden = !isOwner;
    const avatarEdit = document.querySelector(".profile-avatar-edit");
    if (avatarEdit) avatarEdit.hidden = !isOwner;

    const heading = document.querySelector(".profile-heading");
    if (heading) {
      heading.querySelector(".profile-badges")?.remove();
      const badges = document.createElement("div");
      badges.className = "profile-badges";
      if (data?.is_verified) badges.insertAdjacentHTML("beforeend", '<span class="verified-badge" title="Akun terverifikasi">✓ Terverifikasi</span>');
      let isDeveloper = false;
      if (isOwner) {
        let { data: roleData, error: roleError } = await supabase
          .from("profiles")
          .select("debug_access,is_developer")
          .eq("id", profileId)
          .maybeSingle();
        if (roleError && /debug_access|is_developer|schema cache|column/i.test(roleError.message)) {
          const fallback = await supabase.from("profiles").select("debug_access").eq("id", profileId).maybeSingle();
          roleData = fallback.data;
          roleError = fallback.error;
        }
        if (roleError) throw roleError;
        isDeveloper = roleData?.is_developer === true;
        if (roleData?.debug_access) badges.insertAdjacentHTML("beforeend", '<span class="debug-badge" title="Akses debug">⚙ Debug</span>');
        if (isDeveloper) badges.insertAdjacentHTML("beforeend", '<span class="developer-badge" title="Developer">Developer</span>');
      }
      heading.appendChild(badges);

      const developerPanel = document.getElementById("developer-panel");
      if (developerPanel) developerPanel.hidden = !isOwner || !isDeveloper;
      if (developerPanel && !developerPanel.hidden) {
        const roleForm = document.getElementById("role-form");
        if (roleForm && !roleForm.dataset.bound) {
          roleForm.addEventListener("submit", saveMemberRoles);
          roleForm.dataset.bound = "true";
        }
        document.getElementById("refresh-last-visitor")?.addEventListener("click", loadLastVisitor);
        await loadLastVisitor();
      }
    }

    const fallback = document.getElementById("profile-avatar-fallback");
    if (fallback) fallback.textContent = name.charAt(0).toUpperCase();

    const image = document.getElementById("profile-avatar");
    if (image) {
      image.hidden = !data.avatar_url;
      if (data.avatar_url) {
        image.src = data.avatar_url;
        image.onerror = () => {
          image.hidden = true;
          if (fallback) fallback.hidden = false;
        };
        if (fallback) fallback.hidden = true;
      } else if (fallback) {
        fallback.hidden = false;
      }
    }
  }

  async function loadProfileLevel() {
    const panel = document.getElementById("profile-level");
    if (!panel) return;
    panel.hidden = false;

    const status = document.getElementById("profile-level-status");
    const badge = document.getElementById("profile-rank-badge");
    const totalXpDisplay = document.getElementById("profile-total-xp");
    const progress = document.getElementById("profile-level-progress");
    const progressText = document.getElementById("profile-level-progress-text");
    const showUnavailable = (message) => {
      status.textContent = message;
      badge.textContent = "—";
      totalXpDisplay.textContent = "—";
      progress.hidden = true;
      progressText.textContent = "";
    };
    const { data, error } = await supabase.rpc("get_member_level", {
      target_user_id: profileId
    });

    if (error) {
      showUnavailable("Pangkat belum dapat dimuat. Pastikan pembaruan XP pada supabase-forum.sql sudah diterapkan.");
      console.error("Gagal memuat pangkat anggota.", error);
      return;
    }

    const level = data?.[0];
    const totalXp = Number(level?.total_xp);
    const tier = level?.tier;
    const tierClass = { Bronze: "bronze", Silver: "silver", Gold: "gold", Platinum: "platinum" }[tier];
    if (!level || !Number.isFinite(totalXp) || totalXp < 0 || !tierClass) {
      showUnavailable("Data pangkat belum tersedia dengan format yang benar.");
      console.error("Data pangkat anggota tidak valid.", level);
      return;
    }

    badge.textContent = tier;
    badge.className = `rank-badge rank-${tierClass}`;
    totalXpDisplay.textContent = `${totalXp.toLocaleString("id-ID")} XP`;

    progress.hidden = false;
    const nextTierXp = level.next_tier_xp === null ? null : Number(level.next_tier_xp);
    const tierFloor = Number(level.tier_floor);
    if (tier === "Platinum" && nextTierXp === null) {
      progress.max = 1;
      progress.value = 1;
      progressText.textContent = "Pangkat tertinggi telah tercapai.";
    } else if (
      tier !== "Platinum"
      && Number.isFinite(tierFloor)
      && tierFloor >= 0
      && tierFloor <= totalXp
      && Number.isFinite(nextTierXp)
      && nextTierXp > totalXp
      && nextTierXp > tierFloor
      && level.next_tier
    ) {
      progress.max = nextTierXp - tierFloor;
      progress.value = Math.max(0, totalXp - tierFloor);
      progressText.textContent = `${(nextTierXp - totalXp).toLocaleString("id-ID")} XP lagi menuju ${level.next_tier}.`;
    } else {
      showUnavailable("Data kemajuan pangkat belum tersedia dengan benar.");
      console.error("Data kemajuan pangkat anggota tidak valid.", level);
    }
  }

  async function loadPrivateDetails() {
    const about = document.getElementById("profile-about");
    const form = document.getElementById("private-details-form");
    if (form) form.hidden = !isOwner;
    if (!about) return;
    if (!isOwner && !session) {
      about.textContent = "Perkenalan hanya terlihat oleh pemilik dan teman yang sudah diterima.";
      return;
    }

    const { data, error } = await supabase
      .from("member_private_details")
      .select("about")
      .eq("user_id", profileId)
      .maybeSingle();

    if (error) {
      about.textContent = isOwner
        ? "Perkenalan belum dapat dimuat. Pastikan pembaruan skema Supabase sudah diterapkan."
        : "Perkenalan hanya terlihat oleh pemilik dan teman yang sudah diterima.";
      if (isOwner) {
        document.getElementById("private-details-message").textContent = error.message;
        console.error("Gagal memuat perkenalan profil.", error);
      }
      return;
    }

    const introduction = data?.about?.trim() || "";
    if (isOwner) {
      document.getElementById("profile-about-input").value = introduction;
      about.textContent = introduction || "Tambahkan perkenalan singkat agar teman dapat mengenal Anda.";
    } else {
      about.textContent = data
        ? introduction || "Anggota ini belum menambahkan perkenalan."
        : "Perkenalan hanya terlihat oleh pemilik dan teman yang sudah diterima.";
    }
  }

  async function loadMemberRelationship() {
    const container = document.getElementById("member-relationship");
    if (!container) return;
    container.hidden = false;
    container.replaceChildren();

    if (!session) {
      container.appendChild(document.createTextNode("Masuk untuk mengirim permintaan teman. "));
      const login = document.createElement("button");
      login.type = "button";
      login.className = "member-action";
      login.textContent = "Masuk";
      login.addEventListener("click", () => {
        const authLogin = document.querySelector(".auth-login");
        if (authLogin) authLogin.click();
        else container.appendChild(document.createTextNode(" Gunakan tombol Masuk di navigasi."));
      });
      container.appendChild(login);
      return;
    }

    const { data, error } = await supabase
      .from("friend_requests")
      .select("id,requester_id,recipient_id,status")
      .or(`and(requester_id.eq.${session.user.id},recipient_id.eq.${profileId}),and(requester_id.eq.${profileId},recipient_id.eq.${session.user.id})`)
      .maybeSingle();

    if (error) {
      container.textContent = `Status pertemanan tidak dapat dimuat: ${error.message}`;
      console.error("Gagal memuat status pertemanan profil.", error);
      return;
    }

    if (!data) {
      addRelationshipButton(container, "Tambah teman", "request_friend", { target_user_id: profileId });
      return;
    }

    if (data.status === "accepted") {
      container.appendChild(document.createTextNode("Anda berteman dengan anggota ini. "));
      addRelationshipButton(container, "Hapus teman", "remove_friend", { target_user_id: profileId }, true);
      return;
    }

    if (data.requester_id === session.user.id) {
      container.textContent = "Permintaan teman menunggu persetujuan.";
    } else {
      container.appendChild(document.createTextNode("Anggota ini mengirim permintaan teman. "));
      addRelationshipButton(container, "Terima", "respond_friend_request", { target_request_id: data.id, accept_request: true });
      addRelationshipButton(container, "Tolak", "respond_friend_request", { target_request_id: data.id, accept_request: false }, true);
    }
  }

  function addRelationshipButton(container, label, procedure, parameters, secondary) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = secondary ? "member-action member-action-secondary" : "member-action";
    button.textContent = label;
    button.addEventListener("click", async () => {
      if (procedure === "remove_friend" && !window.confirm("Hapus teman ini dari daftar teman Anda?")) return;
      button.disabled = true;
      const { error } = await supabase.rpc(procedure, parameters);
      if (error) {
        button.disabled = false;
        document.getElementById("member-relationship").appendChild(document.createTextNode(` ${error.message}`));
        console.error(`Gagal menjalankan ${procedure}.`, error);
        return;
      }
      await loadMemberRelationship();
      await loadPrivateDetails();
    });
    container.appendChild(button);
  }

  async function savePrivateDetails(event) {
    event.preventDefault();
    const message = document.getElementById("private-details-message");
    const button = document.getElementById("private-details-save");
    button.disabled = true;
    message.textContent = "Menyimpan perkenalan…";
    const { error } = await supabase
      .from("member_private_details")
      .upsert({
        user_id: session.user.id,
        about: document.getElementById("profile-about-input").value.trim(),
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
    button.disabled = false;
    if (error) {
      message.textContent = `Perkenalan tidak dapat disimpan: ${error.message}`;
      console.error("Gagal menyimpan perkenalan profil.", error);
      return;
    }
    message.textContent = "Perkenalan berhasil disimpan.";
    await loadPrivateDetails();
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
      .eq("user_id", profileId)
      .order("created_at", { ascending: false });

    const container = document.getElementById("profile-post-list");
    if (error) {
      container.innerHTML = `<p class="forum-empty-comment">${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      container.innerHTML = `<p class="forum-empty-comment">${isOwner ? "Anda belum menerbitkan artikel." : `${escapeHtml(profileDisplayName)} belum menerbitkan artikel.`}</p>`;
      return;
    }

    container.innerHTML = data.map((post) => `<article class="profile-post"><span>${escapeHtml(post.topic)}</span><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.content).slice(0, 180)}${post.content.length > 180 ? "…" : ""}</p><a href="artikel.html?post=${post.id}">Lihat diskusi</a></article>`).join("");
  }

  initialize();
})();
