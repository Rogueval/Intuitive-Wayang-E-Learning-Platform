(function () {
  const config = window.SUPABASE_CONFIG || {};
  let supabase = null;
  let session = null;
  let posts = [];
  let activeTopic = "Semua";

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

  function formatDate(value) {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  }

  async function initialize() {
    if (!config.url || !config.anonKey) return;

    try {
      const client = await loadSupabase();
      supabase = client.createClient(config.url, config.anonKey);
      const auth = await supabase.auth.getSession();
      session = auth.data.session;
      supabase.auth.onAuthStateChange((_event, nextSession) => {
        session = nextSession;
      });
      await loadPosts();
      bindControls();

      const postId = Number(new URLSearchParams(window.location.search).get("post"));
      if (postId) openPost(postId);
    } catch (error) {
      document.getElementById("forum-posts").innerHTML = `<p class="forum-empty">Gagal memuat forum: ${escapeHtml(error.message)}</p>`;
    }
  }

  async function loadPosts() {
    const { data, error } = await supabase
      .from("posts")
      .select("id,title,topic,content,created_at,edited_at,edit_count,image_url,user_id,profiles(full_name,avatar_url,is_verified,debug_access)")
      .order("created_at", { ascending: document.getElementById("forum-sort")?.value !== "oldest" });

    if (error) throw error;
    posts = data || [];
    renderPosts();
  }

  function renderPosts() {
    const container = document.getElementById("forum-posts");
    const sort = document.getElementById("forum-sort");
    let visible = [...posts];

    if (activeTopic !== "Semua") visible = visible.filter((post) => post.topic === activeTopic);
    if (sort?.value === "oldest") visible.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    document.getElementById("forum-count").textContent = `${visible.length} diskusi ditemukan`;

    if (!visible.length) {
      container.innerHTML = `<div class="forum-empty"><strong>Belum ada diskusi</strong><p>Mulailah topik pertama untuk komunitas.</p></div>`;
      return;
    }

    container.innerHTML = visible.map((post) => {
      const profile = post.profiles || {};
      const name = profile.full_name || "Pengguna";
      const avatar = profile.avatar_url
        ? `<img class="forum-avatar" src="${escapeHtml(profile.avatar_url)}" alt="${escapeHtml(name)}">`
        : `<span class="forum-avatar forum-avatar-text">${escapeHtml(name.charAt(0).toUpperCase())}</span>`;

      const editedLabel = post.edit_count > 0 ? '<span class="edited-label">(diedit)</span>' : "";
      const authorControls = session?.user.id === post.user_id
        ? `<div class="forum-owner-actions">
            ${post.edit_count === 0 ? `<button type="button" class="forum-edit-post" data-post-id="${post.id}">Edit</button>` : ""}
            <button type="button" class="forum-delete-post" data-post-id="${post.id}">Hapus</button>
          </div>`
        : "";

      return `<article class="forum-post" data-post-id="${post.id}">
        ${avatar}
        <div class="forum-post-body">
          <div class="forum-post-meta"><span>${escapeHtml(post.topic)}</span><time>${formatDate(post.created_at)}</time>${editedLabel}</div>
          <h2>${escapeHtml(post.title)}</h2>
          ${post.image_url ? `<img class="forum-post-image" src="${escapeHtml(post.image_url)}" alt="Gambar diskusi ${escapeHtml(post.title)}">` : ""}
          <p>${escapeHtml(post.content).replace(/\n/g, "<br>")}</p>
          <div class="forum-post-actions">
            <button type="button" class="forum-open-post" data-post-id="${post.id}">Lihat diskusi</button>
            <span>oleh <strong>${escapeHtml(name)}</strong>${profileBadges(profile)}</span>
          </div>
          ${authorControls}
        </div>
      </article>`;
    }).join("");

    container.querySelectorAll(".forum-post-image").forEach((image) => {
      image.addEventListener("error", () => {
        const fallback = document.createElement("div");
        fallback.className = "post-image-unavailable";
        fallback.textContent = "Gambar tidak dapat dimuat. Periksa bucket post-images di Supabase.";
        image.replaceWith(fallback);
      }, { once: true });
    });

    container.querySelectorAll(".forum-open-post").forEach((button) => {
      button.addEventListener("click", () => openPost(Number(button.dataset.postId)));
    });

    container.querySelectorAll(".forum-edit-post").forEach((button) => {
      button.addEventListener("click", () => editPost(Number(button.dataset.postId)));
    });

    container.querySelectorAll(".forum-delete-post").forEach((button) => {
      button.addEventListener("click", () => deletePost(Number(button.dataset.postId)));
    });
  }

  function bindControls() {
    document.querySelectorAll(".topic-filter").forEach((button) => {
      button.addEventListener("click", () => {
        activeTopic = button.dataset.topic;
        document.querySelectorAll(".topic-filter").forEach((item) => item.classList.toggle("active", item === button));
        renderPosts();
      });
    });

    document.getElementById("forum-sort").addEventListener("change", () => renderPosts());

    document.getElementById("new-post-button").addEventListener("click", () => {
      if (!session) {
        alert("Silakan masuk terlebih dahulu untuk membuat artikel.");
        return;
      }
      const form = document.getElementById("post-form");
      form.reset();
      delete form.dataset.editPostId;
      document.querySelector("#post-dialog h2").textContent = "Buat artikel";
      document.getElementById("post-submit").textContent = "Publikasikan";
      document.getElementById("post-upload-progress").hidden = true;
      document.getElementById("post-image-preview").hidden = true;
      document.getElementById("post-image-preview").removeAttribute("src");
      document.getElementById("post-message").textContent = "";
      document.getElementById("post-dialog").showModal();
    });

    document.querySelector(".forum-dialog-close").addEventListener("click", () => document.getElementById("post-dialog").close());
    document.getElementById("post-form").addEventListener("submit", createPost);
    document.getElementById("post-image").addEventListener("change", previewPostImage);

    document.getElementById("post-detail-dialog").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
  }

  function previewPostImage(event) {
    const file = event.target.files?.[0];
    const preview = document.getElementById("post-image-preview");
    const message = document.getElementById("post-message");
    message.textContent = "";

    if (!file) {
      preview.hidden = true;
      preview.removeAttribute("src");
      return;
    }

    if (file.type !== "image/png" || !file.name.toLowerCase().endsWith(".png")) {
      event.target.value = "";
      preview.hidden = true;
      message.textContent = "Pilih file PNG yang valid.";
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      event.target.value = "";
      preview.hidden = true;
      message.textContent = "Ukuran gambar maksimal 3 MB.";
      return;
    }

    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  }

  function uploadPostImage(file, path) {
    return new Promise((resolve, reject) => {
      const progressWrap = document.getElementById("post-upload-progress");
      const progressBar = document.getElementById("post-upload-bar");
      const progressLabel = document.getElementById("post-upload-label");
      const progressPercent = document.getElementById("post-upload-percent");
      const uploadUrl = `${config.url.replace(/\/$/, "")}/storage/v1/object/post-images/${path.split("/").map(encodeURIComponent).join("/")}`;
      const request = new XMLHttpRequest();

      progressWrap.hidden = false;
      progressBar.value = 0;
      progressLabel.textContent = "Mengunggah gambar…";
      progressPercent.textContent = "0%";

      request.open("POST", uploadUrl);
      request.setRequestHeader("apikey", config.anonKey);
      request.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
      request.setRequestHeader("Content-Type", "image/png");
      request.setRequestHeader("cache-control", "max-age=3600");

      request.upload.addEventListener("progress", (event) => {
        if (!event.lengthComputable) return;
        const percent = Math.round((event.loaded / event.total) * 100);
        progressBar.value = percent;
        progressPercent.textContent = `${percent}%`;
      });

      request.addEventListener("load", () => {
        if (request.status >= 200 && request.status < 300) {
          progressBar.value = 100;
          progressPercent.textContent = "100%";
          progressLabel.textContent = "Gambar berhasil diunggah";
          resolve();
        } else {
          let reason = `Upload gagal (HTTP ${request.status}).`;
          try {
            const response = JSON.parse(request.responseText);
            reason = response.message || response.error || reason;
          } catch (_) {
            if (request.responseText) reason = request.responseText;
          }
          reject(new Error(reason));
        }
      });

      request.addEventListener("error", () => reject(new Error("Koneksi terputus saat mengunggah gambar.")));
      request.addEventListener("abort", () => reject(new Error("Upload gambar dibatalkan.")));
      request.send(file);
    });
  }

  async function createPost(event) {
    event.preventDefault();
    if (!session) return;

    const submit = document.getElementById("post-submit");
    const message = document.getElementById("post-message");
    submit.disabled = true;
    message.textContent = "Memublikasikan…";

    let imageUrl = null;
    const imageFile = document.getElementById("post-image").files?.[0];

    if (imageFile) {
      if (imageFile.type !== "image/png" || !imageFile.name.toLowerCase().endsWith(".png")) {
        submit.disabled = false;
        message.textContent = "Hanya file PNG yang diperbolehkan.";
        return;
      }
      if (imageFile.size > 3 * 1024 * 1024) {
        submit.disabled = false;
        message.textContent = "Ukuran gambar maksimal 3 MB.";
        return;
      }

      const imagePath = `${session.user.id}/${crypto.randomUUID()}.png`;
      try {
        await uploadPostImage(imageFile, imagePath);
      } catch (uploadError) {
        submit.disabled = false;
        document.getElementById("post-upload-label").textContent = "Upload gagal";
        message.textContent = uploadError.message;
        return;
      }

      const { data: publicData } = supabase.storage.from("post-images").getPublicUrl(imagePath);
      imageUrl = publicData.publicUrl;
    }

    const editPostId = event.currentTarget.dataset.editPostId;
    if (editPostId && !imageFile) {
      imageUrl = posts.find((item) => item.id === Number(editPostId))?.image_url || null;
    }

    let error = null;

    if (editPostId) {
      const { error: rpcError } = await supabase.rpc("edit_own_post", {
        target_post_id: Number(editPostId),
        target_title: document.getElementById("post-title").value.trim(),
        target_topic: document.getElementById("post-topic").value,
        target_content: document.getElementById("post-content").value.trim(),
        target_image_url: imageUrl
      });
      error = rpcError;
      delete event.currentTarget.dataset.editPostId;
    } else {
      const result = await supabase.from("posts").insert({
        user_id: session.user.id,
        title: document.getElementById("post-title").value.trim(),
        topic: document.getElementById("post-topic").value,
        content: document.getElementById("post-content").value.trim(),
        image_url: imageUrl
      });
      error = result.error;
    }

    submit.disabled = false;

    if (error) {
      message.textContent = error.message;
      return;
    }

    event.currentTarget.reset();
    document.querySelector("#post-dialog h2").textContent = "Buat artikel";
    document.getElementById("post-submit").textContent = "Publikasikan";
    delete document.getElementById("post-form").dataset.editPostId;
    document.getElementById("post-dialog").close();
    document.getElementById("post-upload-progress").hidden = true;
    document.getElementById("post-image-preview").hidden = true;
    await loadPosts();
  }

  async function editPost(postId) {
    const post = posts.find((item) => item.id === postId);
    if (!post || post.edit_count > 0) return;

    document.getElementById("post-title").value = post.title;
    document.getElementById("post-topic").value = post.topic;
    document.getElementById("post-content").value = post.content;
    document.getElementById("post-image").value = "";
    document.getElementById("post-message").textContent = "";
    document.getElementById("post-upload-progress").hidden = true;
    const preview = document.getElementById("post-image-preview");
    if (post.image_url) {
      preview.src = post.image_url;
      preview.hidden = false;
    } else {
      preview.removeAttribute("src");
      preview.hidden = true;
    }
    document.querySelector("#post-dialog h2").textContent = "Edit artikel (1 kali)";
    document.getElementById("post-submit").textContent = "Simpan perubahan";

    const form = document.getElementById("post-form");
    form.dataset.editPostId = String(postId);
    document.getElementById("post-dialog").showModal();
  }

  async function deletePost(postId) {
    if (!session) return;
    if (!confirm("Hapus artikel ini secara permanen?")) return;

    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", session.user.id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadPosts();
  }

  async function openPost(postId) {
    const post = posts.find((item) => item.id === postId);
    if (!post) return;

    const { data: comments, error } = await supabase
      .from("comments")
      .select("id,post_id,user_id,parent_id,content,created_at,profiles(full_name,avatar_url,is_verified,debug_access)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error) {
      alert(error.message);
      return;
    }

    const profile = post.profiles || {};
    const detail = document.getElementById("post-detail");
    detail.innerHTML = `<button class="forum-dialog-close detail-close" type="button" aria-label="Tutup">×</button>
      <article class="forum-detail">
        <span class="forum-detail-topic">${escapeHtml(post.topic)}</span>
        <h1>${escapeHtml(post.title)}</h1>
        <p class="forum-detail-author">oleh ${escapeHtml(profile.full_name || "Pengguna")}${profileBadges(profile)} · ${formatDate(post.created_at)}${post.edit_count > 0 ? ' <span class="edited-label">(diedit)</span>' : ""}</p>
        ${post.image_url ? `<img class="forum-post-image" src="${escapeHtml(post.image_url)}" alt="Gambar diskusi ${escapeHtml(post.title)}">` : ""}
        <div class="forum-detail-content">${escapeHtml(post.content).replace(/\n/g, "<br>")}</div>
      </article>
      <section class="forum-comments">
        <h2>Diskusi</h2>
        <div id="comment-list">${renderComments(comments || [])}</div>
        ${session ? `<form id="comment-form"><textarea id="comment-content" rows="3" required maxlength="2000" placeholder="Tulis tanggapan…"></textarea><button class="forum-primary" type="submit">Kirim tanggapan</button></form>` : `<p class="forum-login-note">Masuk untuk menulis tanggapan.</p>`}
      </section>`;

    detail.querySelectorAll(".forum-post-image").forEach((image) => {
      image.addEventListener("error", () => {
        const fallback = document.createElement("div");
        fallback.className = "post-image-unavailable";
        fallback.textContent = "Gambar tidak dapat dimuat. Periksa bucket post-images di Supabase.";
        image.replaceWith(fallback);
      }, { once: true });
    });

    detail.querySelector(".detail-close").addEventListener("click", () => document.getElementById("post-detail-dialog").close());

    const commentForm = detail.querySelector("#comment-form");
    if (commentForm) commentForm.addEventListener("submit", (event) => addComment(event, postId, null));

    detail.querySelectorAll(".forum-reply-button").forEach((button) => {
      button.addEventListener("click", () => showReplyForm(button, postId));
    });

    const detailDialog = document.getElementById("post-detail-dialog");
    if (!detailDialog.open) detailDialog.showModal();
  }

  function renderComments(comments) {
    if (!comments.length) return `<p class="forum-empty-comment">Belum ada tanggapan.</p>`;

    function renderNode(comment, depth) {
      const profile = comment.profiles || {};
      const name = profile.full_name || "Pengguna";
      const avatar = profile.avatar_url
        ? `<img src="${escapeHtml(profile.avatar_url)}" alt="">`
        : `<span>${escapeHtml(name.charAt(0).toUpperCase())}</span>`;

      const children = comments.filter((item) => item.parent_id === comment.id).map((child) => renderNode(child, depth + 1)).join("");
      return `<div class="forum-comment" style="margin-left:${Math.min(depth, 3) * 24}px">
        <div class="forum-comment-avatar">${avatar}</div>
        <div class="forum-comment-body"><p class="forum-comment-meta"><strong>${escapeHtml(name)}</strong>${profileBadges(profile)} · ${formatDate(comment.created_at)}</p><p>${escapeHtml(comment.content).replace(/\n/g, "<br>")}</p>${session ? `<button type="button" class="forum-reply-button" data-comment-id="${comment.id}">Balas</button>` : ""}</div>
        ${children}
      </div>`;
    }

    return comments.filter((comment) => !comment.parent_id).map((comment) => renderNode(comment, 0)).join("");
  }

  function showReplyForm(button, postId) {
    const existing = document.querySelector(".forum-inline-reply");
    if (existing) existing.remove();

    const form = document.createElement("form");
    form.className = "forum-inline-reply";
    form.innerHTML = `<textarea required rows="2" maxlength="2000" placeholder="Tulis balasan…"></textarea><button class="forum-primary" type="submit">Balas</button>`;
    button.insertAdjacentElement("afterend", form);
    form.addEventListener("submit", (event) => addComment(event, postId, Number(button.dataset.commentId)));
  }

  async function addComment(event, postId, parentId) {
    event.preventDefault();
    if (!session) return;

    const textarea = event.currentTarget.querySelector("textarea");
    const content = textarea.value.trim();
    if (!content) return;

    const { error } = await supabase.from("comments").insert({
      post_id: postId,
      user_id: session.user.id,
      parent_id: parentId,
      content
    });

    if (error) {
      alert(error.message);
      return;
    }

    const detailDialog = document.getElementById("post-detail-dialog");
    if (detailDialog.open) detailDialog.close();
    detailDialog.showModal();
  }

  function profileBadges(profile) {
    let badges = "";
    if (profile?.is_verified) badges += '<span class="verified-badge forum-badge" title="Akun terverifikasi">✓</span>';
    if (profile?.debug_access) badges += '<span class="debug-badge forum-badge" title="Akses debug">⚙</span>';
    return badges;
  }

  initialize();
})();
