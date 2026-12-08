(function () {
  const config = window.SUPABASE_CONFIG || {};
  const tierClasses = {
    Bronze: "bronze",
    Silver: "silver",
    Gold: "gold",
    Platinum: "platinum"
  };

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

  function setStatus(message) {
    document.getElementById("ranking-status").textContent = message;
  }

  function renderRankings(members) {
    const list = document.getElementById("ranking-list");
    const empty = document.getElementById("ranking-empty");
    list.replaceChildren();

    if (!Array.isArray(members)) {
      setStatus("Data peringkat tidak tersedia dalam format yang benar.");
      console.error("Respons peringkat tidak valid.", members);
      return;
    }

    if (members.length === 0) {
      empty.hidden = false;
      setStatus("Belum ada anggota yang terdaftar untuk ditampilkan.");
      return;
    }

    for (const member of members) {
      const rank = Number(member.rank_position);
      const totalXp = Number(member.total_xp);
      const tierClass = tierClasses[member.tier];
      if (
        !Number.isSafeInteger(rank)
        || rank < 1
        || !Number.isFinite(totalXp)
        || totalXp < 0
        || !tierClass
        || typeof member.user_id !== "string"
        || !member.user_id
      ) {
        setStatus("Data peringkat tidak tersedia dalam format yang benar.");
        console.error("Data anggota di peringkat tidak valid.", member);
        list.replaceChildren();
        return;
      }

      const row = document.createElement("li");
      row.className = "ranking-row";

      const position = document.createElement("span");
      position.className = "ranking-position";
      position.textContent = `#${rank.toLocaleString("id-ID")}`;

      const name = document.createElement("a");
      name.className = "ranking-member-link";
      name.href = `profile.html?id=${encodeURIComponent(member.user_id)}`;
      name.textContent = member.full_name || "Pengguna";

      const score = document.createElement("div");
      score.className = "ranking-score";

      const xp = document.createElement("strong");
      xp.textContent = `${totalXp.toLocaleString("id-ID")} XP`;

      const badge = document.createElement("span");
      badge.className = `rank-badge rank-${tierClass}`;
      badge.textContent = member.tier;

      score.append(xp, badge);
      row.append(position, name, score);
      list.appendChild(row);
    }

    setStatus(`Menampilkan ${members.length.toLocaleString("id-ID")} anggota.`);
  }

  async function initialize() {
    if (!config.url || !config.anonKey || config.url.includes("YOUR_")) {
      setStatus("Konfigurasi Supabase belum tersedia. Isi js/supabase-config.js untuk memuat peringkat.");
      return;
    }

    try {
      let supabase = window.wayangSupabaseReady ? await window.wayangSupabaseReady : null;
      if (!supabase) {
        const client = await loadSupabase();
        supabase = client.createClient(config.url, config.anonKey);
      }

      const { data, error } = await supabase.rpc("get_member_rankings");
      if (error) {
        setStatus("Peringkat belum dapat dimuat. Pastikan pembaruan XP pada supabase-forum.sql sudah diterapkan.");
        console.error("Gagal memuat peringkat anggota.", error);
        return;
      }

      renderRankings(data);
    } catch (error) {
      setStatus(`Peringkat tidak dapat dimuat: ${error.message}.`);
      console.error("Gagal memuat peringkat anggota.", error);
    }
  }

  initialize();
})();
