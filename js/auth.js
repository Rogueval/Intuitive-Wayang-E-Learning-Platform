(function () {
  const config = window.SUPABASE_CONFIG || {};
  const configured = config.url && config.anonKey && !config.url.includes("YOUR_");
  let supabase = null;
  let recordedSiteAccessUserId = null;

  function publishSupabaseClient(client) {
    window.wayangSupabase = client;
    if (typeof window.resolveWayangSupabase === "function") {
      window.resolveWayangSupabase(client);
    }
  }

  function loadSupabase() {
    return new Promise((resolve, reject) => {
      if (window.supabase) return resolve(window.supabase);
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      script.onload = () => resolve(window.supabase);
      script.onerror = () => reject(new Error("Tidak dapat memuat layanan autentikasi."));
      document.head.appendChild(script);
    });
  }

  function createModal() {
    if (document.getElementById("auth-modal")) return;

    const modal = document.createElement("div");
    modal.id = "auth-modal";
    modal.className = "auth-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "auth-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="auth-backdrop" data-auth-close></div>
      <div class="auth-card">
        <button class="auth-close" type="button" aria-label="Tutup" data-auth-close>×</button>
        <svg class="auth-icon" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" fill="#e0ac4c"/><circle cx="30" cy="23" r="9" fill="#1b0f0a"/><path d="M12 48c2-12 10-18 18-18s16 6 18 18" fill="#1b0f0a"/></svg>
        <p class="auth-eyebrow">Forum E-Learning Wayang</p>
        <h2 id="auth-title">Masuk ke akun</h2>
        <div class="auth-tabs" role="tablist">
          <button type="button" class="auth-tab active" data-auth-mode="login">Masuk</button>
          <button type="button" class="auth-tab" data-auth-mode="register">Daftar</button>
        </div>
        <form id="auth-form">
          <label class="auth-name-field" hidden>Nama lengkap
            <input id="auth-name" type="text" autocomplete="name" placeholder="Nama lengkap">
          </label>
          <label>Email
            <input id="auth-email" type="email" autocomplete="email" required placeholder="nama@email.com">
          </label>
          <label>Kata sandi
            <input id="auth-password" type="password" autocomplete="current-password" minlength="6" required placeholder="Minimal 6 karakter">
          </label>
          <p id="auth-email-tip" class="auth-email-tip" hidden>Jika email konfirmasi belum terlihat, periksa folder Spam atau Junk.</p>
          <p id="auth-message" class="auth-message" role="status"></p>
          <button id="auth-submit" class="auth-submit" type="submit">Masuk</button>
        </form>
      </div>`;

    document.body.appendChild(modal);

    modal.querySelectorAll("[data-auth-close]").forEach((element) => {
      element.addEventListener("click", closeModal);
    });

    modal.querySelectorAll("[data-auth-mode]").forEach((tab) => {
      tab.addEventListener("click", () => setMode(tab.dataset.authMode));
    });

    document.getElementById("auth-form").addEventListener("submit", handleSubmit);
  }

  let currentMode = "login";

  function openModal(mode = "login") {
    createModal();
    setMode(mode);
    const modal = document.getElementById("auth-modal");
    modal.hidden = false;
    document.body.classList.add("auth-open");
    setTimeout(() => document.getElementById("auth-email").focus(), 50);
  }

  function closeModal() {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("auth-open");
  }

  function setMode(mode) {
    currentMode = mode;
    const modal = document.getElementById("auth-modal");
    if (!modal) return;

    modal.querySelectorAll(".auth-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.authMode === mode);
    });

    modal.querySelector(".auth-name-field").hidden = mode !== "register";
    document.getElementById("auth-email-tip").hidden = mode !== "register";
    document.getElementById("auth-name").required = mode === "register";
    document.getElementById("auth-password").autocomplete = mode === "register" ? "new-password" : "current-password";
    document.getElementById("auth-title").textContent = mode === "register" ? "Buat akun baru" : "Masuk ke akun";
    document.getElementById("auth-submit").textContent = mode === "register" ? "Daftar sekarang" : "Masuk";
    document.getElementById("auth-message").textContent = "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    const name = document.getElementById("auth-name").value.trim();
    const message = document.getElementById("auth-message");
    const submit = document.getElementById("auth-submit");

    if (!configured) {
      message.textContent = "Konfigurasi Supabase belum diisi pada js/supabase-config.js.";
      return;
    }

    submit.disabled = true;
    message.textContent = "Memproses…";

    try {
      if (!supabase) {
        const client = await loadSupabase();
        supabase = client.createClient(config.url, config.anonKey);
      }

      if (currentMode === "register") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } }
        });
        if (error) throw error;
        message.textContent = "Pendaftaran berhasil. Periksa inbox dan folder Spam/Junk untuk email konfirmasi.";
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        message.textContent = "Berhasil masuk.";
        setTimeout(closeModal, 500);
      }
    } catch (error) {
      message.textContent = error.message || "Terjadi kesalahan saat autentikasi.";
    } finally {
      submit.disabled = false;
    }
  }

  function recordSiteAccess(session) {
    const userId = session?.user?.id;
    if (!supabase || !userId || recordedSiteAccessUserId === userId) return;

    recordedSiteAccessUserId = userId;
    supabase.rpc("record_site_access").then(({ error }) => {
      if (error) recordedSiteAccessUserId = null;
    }).catch(() => {
      recordedSiteAccessUserId = null;
    });
  }

  async function showSessionWelcome(session) {
    if (!session?.user || typeof window.showWelcomeToast !== "function") return;
    const welcomeKey = `welcomed_${session.user.id}_${session.user.last_sign_in_at || "session"}`;
    if (sessionStorage.getItem(welcomeKey)) return;
    sessionStorage.setItem(welcomeKey, "1");

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name,avatar_url")
      .eq("id", session.user.id)
      .maybeSingle();

    const displayName = profile?.full_name || session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Pengguna";
    window.showWelcomeToast(displayName, false, profile?.avatar_url);
  }

  function addHeaderControls(session) {
    const nav = document.getElementById("nav");
    if (!nav) return;

    let controls = document.getElementById("auth-controls");
    if (!controls) {
      controls = document.createElement("div");
      controls.id = "auth-controls";
      controls.className = "auth-controls";
      nav.appendChild(controls);
    }

    if (session) {
      const displayName = session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Pengguna";
      controls.innerHTML = `<a class="auth-profile" href="profile.html" title="Lihat profil ${displayName}"><span class="auth-avatar">${displayName.charAt(0).toUpperCase()}</span><span class="auth-user">${displayName}</span></a><button type="button" class="auth-logout">Keluar</button>`;
      controls.querySelector(".auth-logout").addEventListener("click", logout);

      if (supabase) {
        supabase.from("profiles").upsert(
          { id: session.user.id, full_name: displayName },
          { onConflict: "id", ignoreDuplicates: true }
        ).then(() => {
          return supabase.from("profiles").select("avatar_url").eq("id", session.user.id).maybeSingle();
        }).then(({ data }) => {
          if (data?.avatar_url) {
            const avatar = controls.querySelector(".auth-avatar");
            avatar.textContent = "";
            avatar.style.backgroundImage = `url("${data.avatar_url}")`;
            avatar.style.backgroundSize = "cover";
            avatar.style.backgroundPosition = "center";
          }
        });
      }
    } else {
      controls.innerHTML = `<button type="button" class="auth-login">Masuk</button><button type="button" class="auth-register">Daftar</button>`;
      controls.querySelector(".auth-login").addEventListener("click", () => openModal("login"));
      controls.querySelector(".auth-register").addEventListener("click", () => openModal("register"));
    }

    recordSiteAccess(session);
    updateHomePrompt(Boolean(session));
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
  }

  function updateHomePrompt(isLoggedIn) {
    if (document.body.dataset.page !== "beranda") return;
    const cta = document.querySelector(".hero .cta");
    if (!cta || document.querySelector(".auth-home-cta")) {
      if (isLoggedIn && document.querySelector(".auth-home-cta")) {
        document.querySelector(".auth-home-cta").remove();
      }
      return;
    }

    if (!isLoggedIn) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn auth-home-cta";
      button.textContent = "Masuk untuk menyimpan progres";
      button.addEventListener("click", () => openModal("login"));
      cta.appendChild(button);
    }
  }

  async function initialize() {
    createModal();

    if (!configured) {
      addHeaderControls(null);
      publishSupabaseClient(null);
      return;
    }

    try {
      const client = await loadSupabase();
      supabase = client.createClient(config.url, config.anonKey);
      const { data } = await supabase.auth.getSession();
      addHeaderControls(data.session);
      publishSupabaseClient(supabase);
      if (data.session) {
        showSessionWelcome(data.session);
      } else if (!sessionStorage.getItem("welcome_guest_shown") && typeof window.showWelcomeToast === "function") {
        sessionStorage.setItem("welcome_guest_shown", "1");
        window.showWelcomeToast("", true);
      }

      supabase.auth.onAuthStateChange(async (event, session) => {
        addHeaderControls(session);

        if (event === "SIGNED_IN" && session?.user) {
          showSessionWelcome(session);
        }
      });
    } catch (error) {
      addHeaderControls(null);
      publishSupabaseClient(supabase);
    }
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });

  initialize();
})();
