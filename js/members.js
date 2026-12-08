(function () {
  const config = window.SUPABASE_CONFIG || {};
  let supabase = null;
  let session = null;
  let friendRequests = [];
  let directoryMembers = [];
  let directoryTimer = null;
  let directoryRevision = 0;
  let relationshipRevision = 0;

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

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

  async function initialize() {
    document.getElementById("members-login-button").addEventListener("click", openLogin);
    document.getElementById("members-search").addEventListener("input", () => {
      clearTimeout(directoryTimer);
      directoryTimer = setTimeout(() => loadDirectory(document.getElementById("members-search").value.trim()), 250);
    });

    if (!config.url || !config.anonKey || config.url.includes("YOUR_")) {
      showUnavailable("Konfigurasi Supabase belum tersedia. Isi js/supabase-config.js untuk membuka direktori.");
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
      setSession(data.session);
      supabase.auth.onAuthStateChange((_event, nextSession) => {
        window.setTimeout(() => setSession(nextSession), 0);
      });
    } catch (error) {
      showUnavailable(`Gagal memuat komunitas: ${error.message}`);
      console.error("Gagal memuat direktori anggota.", error);
    }
  }

  function showUnavailable(message) {
    document.getElementById("members-status").textContent = message;
    document.getElementById("members-login-prompt").hidden = true;
    document.getElementById("members-app").hidden = true;
  }

  function setSession(nextSession) {
    const previousUserId = session?.user?.id;
    const nextUserId = nextSession?.user?.id;
    if (previousUserId !== nextUserId) {
      friendRequests = [];
      directoryMembers = [];
      clearLists();
    }
    relationshipRevision++;
    session = nextSession;
    const app = document.getElementById("members-app");
    const loginPrompt = document.getElementById("members-login-prompt");
    app.hidden = !session;
    loginPrompt.hidden = Boolean(session);

    if (!session) {
      document.getElementById("members-status").textContent = "Direktori hanya tersedia setelah masuk.";
      clearLists();
      return;
    }

    document.getElementById("members-status").textContent = "Memuat anggota dan permintaan teman…";
    loadCommunity();
  }

  function openLogin() {
    const loginButton = document.querySelector(".auth-login");
    if (loginButton) {
      loginButton.click();
      return;
    }
    document.getElementById("members-status").textContent = "Gunakan tombol Masuk di navigasi untuk masuk ke akun.";
  }

  function clearLists() {
    ["members-directory", "friend-requests", "member-friends"].forEach((id) => {
      document.getElementById(id).replaceChildren();
    });
  }

  async function loadCommunity() {
    const results = await Promise.all([loadDirectory(document.getElementById("members-search").value.trim()), loadRelationships()]);
    if (results.every(Boolean)) {
      document.getElementById("members-status").textContent = "Direktori hanya menampilkan nama dan foto profil.";
    }
  }

  async function loadDirectory(searchTerm) {
    if (!session) return false;
    const revision = ++directoryRevision;
    const container = document.getElementById("members-directory");
    container.replaceChildren(makeElement("p", "members-empty", "Memuat anggota…"));
    const { data, error } = await supabase.rpc("list_member_directory", {
      search_term: searchTerm || null
    });

    if (revision !== directoryRevision || !session) return false;
    if (error) {
      container.replaceChildren(makeElement("p", "members-error", `Direktori tidak dapat dimuat: ${error.message}. Pastikan supabase-forum.sql sudah diterapkan.`));
      console.error("Gagal memuat direktori anggota.", error);
      return false;
    }

    directoryMembers = data || [];
    renderDirectory();
    return true;
  }

  async function loadRelationships() {
    const revision = ++relationshipRevision;
    const requestedUserId = session.user.id;
    const { data, error } = await supabase
      .from("friend_requests")
      .select("id,requester_id,recipient_id,status,created_at")
      .or(`requester_id.eq.${requestedUserId},recipient_id.eq.${requestedUserId}`)
      .order("created_at", { ascending: false });

    if (revision !== relationshipRevision || !session || session.user.id !== requestedUserId) return false;
    if (error) {
      document.getElementById("friend-requests").replaceChildren(
        makeElement("p", "members-error", `Permintaan teman tidak dapat dimuat: ${error.message}. Pastikan skema pertemanan sudah diterapkan.`)
      );
      document.getElementById("member-friends").replaceChildren();
      console.error("Gagal memuat permintaan pertemanan.", error);
      return false;
    }

    friendRequests = data || [];
    const otherMemberIds = [...new Set(friendRequests.map((request) =>
      request.requester_id === session.user.id ? request.recipient_id : request.requester_id
    ))];
    let profiles = [];
    if (otherMemberIds.length) {
      const profileResult = await supabase
        .from("profiles")
        .select("id,full_name,avatar_url")
        .in("id", otherMemberIds);
      if (revision !== relationshipRevision || !session || session.user.id !== requestedUserId) return false;
      if (profileResult.error) {
        document.getElementById("friend-requests").replaceChildren(
          makeElement("p", "members-error", `Nama anggota tidak dapat dimuat: ${profileResult.error.message}`)
        );
        document.getElementById("member-friends").replaceChildren();
        console.error("Gagal memuat nama anggota terkait.", profileResult.error);
        return false;
      }
      profiles = profileResult.data || [];
    }

    const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
    renderRelationships(profileById);
    renderDirectory();
    return true;
  }

  function relationshipFor(memberId) {
    return friendRequests.find((request) =>
      request.requester_id === memberId && request.recipient_id === session.user.id
      || request.recipient_id === memberId && request.requester_id === session.user.id
    );
  }

  function renderDirectory() {
    const container = document.getElementById("members-directory");
    container.replaceChildren();

    if (!directoryMembers.length) {
      container.appendChild(makeElement("p", "members-empty", "Anggota tidak ditemukan."));
      return;
    }

    directoryMembers.forEach((member) => {
      const card = createMemberCard(member);
      const relationship = relationshipFor(member.member_id);
      const isOutgoing = relationship?.requester_id === session.user.id;

      if (relationship?.status === "accepted") {
        card.appendChild(makeElement("span", "member-state", "Teman"));
      } else if (relationship?.status === "pending") {
        card.appendChild(makeElement("span", "member-state", isOutgoing ? "Menunggu persetujuan" : "Permintaan masuk"));
      } else {
        const requestButton = makeElement("button", "member-action", "Tambah teman");
        requestButton.type = "button";
        requestButton.addEventListener("click", () => sendRequest(member.member_id, requestButton));
        card.appendChild(requestButton);
      }
      container.appendChild(card);
    });
  }

  function renderRelationships(profileById) {
    const requestsContainer = document.getElementById("friend-requests");
    const friendsContainer = document.getElementById("member-friends");
    requestsContainer.replaceChildren();
    friendsContainer.replaceChildren();

    const activeRequests = friendRequests.filter((request) => request.status === "pending");
    const acceptedRequests = friendRequests.filter((request) => request.status === "accepted");

    if (!activeRequests.length) {
      requestsContainer.appendChild(makeElement("p", "members-empty", "Belum ada permintaan teman."));
    }
    activeRequests.forEach((request) => {
      const incoming = request.recipient_id === session.user.id;
      const otherId = incoming ? request.requester_id : request.recipient_id;
      const profile = profileById.get(otherId) || { id: otherId, full_name: "Anggota", avatar_url: null };
      const card = createMemberCard({ member_id: profile.id, full_name: profile.full_name, avatar_url: profile.avatar_url });
      card.appendChild(makeElement("span", "member-state", incoming ? "Ingin berteman dengan Anda" : "Menunggu jawaban"));
      if (incoming) {
        const actions = makeElement("div", "member-actions");
        const accept = makeElement("button", "member-action", "Terima");
        const decline = makeElement("button", "member-action member-action-secondary", "Tolak");
        accept.type = decline.type = "button";
        accept.addEventListener("click", () => respondToRequest(request.id, true, accept));
        decline.addEventListener("click", () => respondToRequest(request.id, false, decline));
        actions.append(accept, decline);
        card.appendChild(actions);
      }
      requestsContainer.appendChild(card);
    });

    if (!acceptedRequests.length) {
      friendsContainer.appendChild(makeElement("p", "members-empty", "Teman yang menerima permintaan akan tampil di sini."));
    }
    acceptedRequests.forEach((request) => {
      const otherId = request.requester_id === session.user.id ? request.recipient_id : request.requester_id;
      const profile = profileById.get(otherId) || { id: otherId, full_name: "Anggota", avatar_url: null };
      const card = createMemberCard({ member_id: profile.id, full_name: profile.full_name, avatar_url: profile.avatar_url });
      const removeButton = makeElement("button", "member-action member-action-secondary", "Hapus teman");
      removeButton.type = "button";
      removeButton.addEventListener("click", () => removeFriend(otherId, removeButton));
      card.appendChild(removeButton);
      friendsContainer.appendChild(card);
    });
  }

  function createMemberCard(member) {
    const card = makeElement("article", "member-card");
    const avatar = makeElement("div", "member-avatar");
    const imageUrl = member.avatar_url ? safeAvatarUrl(member.avatar_url) : null;
    if (imageUrl) {
      const image = makeElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      image.addEventListener("error", () => {
        image.replaceWith(makeElement("span", "", initial(member.full_name)));
      }, { once: true });
      avatar.appendChild(image);
    } else {
      avatar.appendChild(makeElement("span", "", initial(member.full_name)));
    }

    const memberId = member.member_id || member.id || member.user_id;
    const name = member.full_name || "Pengguna";
    card.appendChild(avatar);
    if (!memberId) {
      console.error("Profil anggota tidak memiliki ID sehingga tautan profil tidak dapat dibuat.");
      card.appendChild(makeElement("strong", "member-name", name));
      return card;
    }

    const profileUrl = `profile.html?id=${encodeURIComponent(memberId)}`;
    const nameLink = makeElement("a", "member-name member-name-link", name);
    nameLink.href = profileUrl;
    nameLink.setAttribute("aria-label", `Lihat profil ${name}`);
    const profileLink = makeElement("a", "member-profile-prompt", "Lihat profil");
    profileLink.href = profileUrl;
    card.append(nameLink, profileLink);
    return card;
  }

  function initial(name) {
    return (String(name || "P").trim().charAt(0) || "P").toLocaleUpperCase("id-ID");
  }

  function safeAvatarUrl(value) {
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === "https:" || url.origin === window.location.origin ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  async function sendRequest(targetId, button) {
    button.disabled = true;
    const { error } = await supabase.rpc("request_friend", { target_user_id: targetId });
    if (error) {
      document.getElementById("members-status").textContent = `Permintaan tidak terkirim: ${error.message}`;
      console.error("Gagal mengirim permintaan teman.", error);
      button.disabled = false;
      return;
    }
    await loadCommunity();
  }

  async function respondToRequest(requestId, accept, button) {
    button.disabled = true;
    const { error } = await supabase.rpc("respond_friend_request", {
      target_request_id: requestId,
      accept_request: accept
    });
    if (error) {
      document.getElementById("members-status").textContent = `Permintaan tidak dapat diperbarui: ${error.message}`;
      console.error("Gagal merespons permintaan teman.", error);
      button.disabled = false;
      return;
    }
    await loadCommunity();
  }

  async function removeFriend(memberId, button) {
    if (!window.confirm("Hapus teman ini dari daftar teman Anda?")) return;
    button.disabled = true;
    const { error } = await supabase.rpc("remove_friend", { target_user_id: memberId });
    if (error) {
      document.getElementById("members-status").textContent = `Teman tidak dapat dihapus: ${error.message}`;
      console.error("Gagal menghapus teman.", error);
      button.disabled = false;
      return;
    }
    await loadCommunity();
  }

  initialize();
})();
