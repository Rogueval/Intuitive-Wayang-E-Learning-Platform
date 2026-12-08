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
      .select("id,title,topic,content,created_at,user_id,profiles(full_name,avatar_url)")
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

      return `<article class="forum-post" data-post-id="${post.id}">
        ${avatar}
        <div class="forum-post-body">
          <div class="forum-post-meta"><span>${escapeHtml(post.topic)}</span><time>${formatDate(post.created_at)}</time></div>
          <h2>${escapeHtml(post.title)}</h2>
          <p>${escapeHtml(post.content).replace(/\n/g, "<br>")}</p>
          <div class="forum-post-actions">
            <button type="button" class="forum-open-post" data-post-id="${post.id}">Lihat diskusi</button>
            <span>oleh <strong>${escapeHtml(name)}</strong></span>
          </div>
        </div>
      </article>`;
    }).join("");

    container.querySelectorAll(".forum-open-post").forEach((button) => {
      button.addEventListener("click", () => openPost(Number(button.dataset.postId)));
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
      document.getElementById("post-dialog").showModal();
    });

    document.querySelector(".forum-dialog-close").addEventListener("click", () => document.getElementById("post-dialog").close());
    document.getElementById("post-form").addEventListener("submit", createPost);

    document.getElementById("post-detail-dialog").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
  }

  async function createPost(event) {
    event.preventDefault();
    if (!session) return;

    const submit = document.getElementById("post-submit");
    const message = document.getElementById("post-message");
    submit.disabled = true;
    message.textContent = "Memublikasikan…";

    const { error } = await supabase.from("posts").insert({
      user_id: session.user.id,
      title: document.getElementById("post-title").value.trim(),
      topic: document.getElementById("post-topic").value,
      content: document.getElementById("post-content").value.trim()
    });

    submit.disabled = false;

    if (error) {
      message.textContent = error.message;
      return;
    }

    event.currentTarget.reset();
    document.getElementById("post-dialog").close();
    await loadPosts();
  }

  async function openPost(postId) {
    const post = posts.find((item) => item.id === postId);
    if (!post) return;

    const { data: comments, error } = await supabase
      .from("comments")
      .select("id,post_id,user_id,parent_id,content,created_at,profiles(full_name,avatar_url)")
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
        <p class="forum-detail-author">oleh ${escapeHtml(profile.full_name || "Pengguna")} · ${formatDate(post.created_at)}</p>
        <div class="forum-detail-content">${escapeHtml(post.content).replace(/\n/g, "<br>")}</div>
      </article>
      <section class="forum-comments">
        <h2>Diskusi</h2>
        <div id="comment-list">${renderComments(comments || [])}</div>
        ${session ? `<form id="comment-form"><textarea id="comment-content" rows="3" required maxlength="2000" placeholder="Tulis tanggapan…"></textarea><button class="forum-primary" type="submit">Kirim tanggapan</button></form>` : `<p class="forum-login-note">Masuk untuk menulis tanggapan.</p>`}
      </section>`;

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
        <div class="forum-comment-body"><p class="forum-comment-meta"><strong>${escapeHtml(name)}</strong> · ${formatDate(comment.created_at)}</p><p>${escapeHtml(comment.content).replace(/\n/g, "<br>")}</p>${session ? `<button type="button" class="forum-reply-button" data-comment-id="${comment.id}">Balas</button>` : ""}</div>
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
        <div class="forum-comment-body"><p class="forum-comment-meta"><strong>${escapeHtml(name)}</strong> · ${formatDate(comment.created_at)}</p><p>${escapeHtml(comment.content).replace(/\n/g, "<br>")}</p>${session ? `<button type="button" class="forum-reply-button" data-comment-id="${comment.id}">Balas</button>` : ""}</div>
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

  initialize();
})();
