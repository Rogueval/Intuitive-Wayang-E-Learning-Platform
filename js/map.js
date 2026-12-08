(function () {
  const config = window.SUPABASE_CONFIG || {};
  const svgNamespace = "http://www.w3.org/2000/svg";
  const legacyPinCoordinates = {
    "wayang-golek-jawa-barat": [42, 69, 29.67, 67.34],
    "wayang-kulit-betawi": [44, 69, 28.20, 64.63],
    "wayang-kulit-yogyakarta": [49, 70, 34.97, 70.72],
    "wayang-kulit-surakarta": [53, 69, 35.82, 69.84],
    "wayang-klitik-jawa-timur": [58, 70, 39.54, 68.62],
    "wayang-beber-pacitan": [59, 72, 36.38, 72.27],
    "wayang-parwa-bali": [64, 72, 44.22, 73.08],
    "wayang-kulit-palembang": [22, 51, 24.17, 52.21],
    "wayang-kulit-banjar": [48, 42, 43.07, 53.53],
    "wayang-sasak-lombok": [68, 72, 46.35, 74]
  };
  let supabase = null;
  let session = null;
  let canManageOrigins = false;
  let origins = [];
  let selectedOriginId = null;
  let editingOriginId = null;
  let imagePreviewUrl = null;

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
    document.getElementById("map-status").textContent = message;
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function getOriginCoordinates(origin) {
    let mapX = Number(origin.map_x);
    let mapY = Number(origin.map_y);
    const legacy = legacyPinCoordinates[origin.slug];
    if (legacy && mapX === legacy[0] && mapY === legacy[1]) {
      mapX = legacy[2];
      mapY = legacy[3];
    }
    const x = mapX * 10;
    const y = mapY * 5;
    return { mapX, mapY, x, y, actualX: x, actualY: y };
  }

  function safeImageUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === "https:" || url.origin === window.location.origin ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  async function initialize() {
    bindMap();
    bindEditor();

    if (!config.url || !config.anonKey || config.url.includes("YOUR_")) {
      setStatus("Konfigurasi Supabase belum tersedia. Isi js/supabase-config.js untuk memuat data peta.");
      return;
    }

    try {
      if (window.wayangSupabaseReady) supabase = await window.wayangSupabaseReady;
      if (!supabase) {
        const client = await loadSupabase();
        supabase = client.createClient(config.url, config.anonKey);
      }
      const { data: authData, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      session = authData.session;
      if (session) await checkEditorRole();
      await loadOrigins();
    } catch (error) {
      setStatus(`Gagal memuat peta wayang: ${error.message}`);
      console.error("Gagal memuat peta wayang.", error);
    }
  }

  async function checkEditorRole() {
    const { data, error } = await supabase
      .from("profiles")
      .select("is_developer,debug_access")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) {
      document.getElementById("map-editor-status").textContent = `Akses editor tidak dapat diperiksa: ${error.message}`;
      console.error("Gagal memeriksa hak editor peta.", error);
      return;
    }

    canManageOrigins = data?.is_developer === true && data?.debug_access === true;
    document.getElementById("map-editor").hidden = !canManageOrigins;
  }

  async function loadOrigins() {
    const { data, error } = await supabase
      .from("wayang_origins")
      .select("id,slug,wayang_name,province,region,island,description,map_x,map_y,image_url")
      .order("wayang_name", { ascending: true });

    if (error) {
      setStatus(`Data peta belum tersedia: ${error.message}. Pastikan supabase-forum.sql sudah diterapkan.`);
      console.error("Gagal mengambil katalog asal wayang.", error);
      return;
    }

    origins = data || [];
    setStatus(origins.length
      ? `${origins.length} entri wayang tersedia. Pilih penanda untuk melihat informasi.`
      : "Belum ada data wayang. Developer dengan akses debug dapat menambahkan entri.");
    renderOrigins();
  }

  function renderOrigins() {
    renderMarkers();
    renderOriginList();
    const selected = origins.find((origin) => origin.id === selectedOriginId);
    if (selected) renderOriginDetail(selected);
    else renderEmptyDetail();
  }

  function renderMarkers() {
    const markerGroup = document.getElementById("wayang-map-markers");
    markerGroup.replaceChildren();
    const positions = getMarkerPositions();

    origins.forEach((origin) => {
      const position = positions.get(origin.id);
      if (position.x !== position.actualX || position.y !== position.actualY) {
        const connector = document.createElementNS(svgNamespace, "line");
        connector.setAttribute("class", "origin-marker-connector");
        connector.setAttribute("x1", String(position.actualX));
        connector.setAttribute("y1", String(position.actualY));
        connector.setAttribute("x2", String(position.x));
        connector.setAttribute("y2", String(position.y));
        connector.setAttribute("aria-hidden", "true");
        markerGroup.appendChild(connector);
      }

      const marker = document.createElementNS(svgNamespace, "g");
      marker.classList.add("origin-marker");
      if (origin.id === selectedOriginId) marker.classList.add("selected");
      marker.setAttribute("transform", `translate(${position.x} ${position.y})`);
      marker.setAttribute("role", "button");
      marker.setAttribute("tabindex", "0");
      marker.setAttribute("aria-label", `${origin.wayang_name}, ${origin.region}, ${origin.province}`);
      marker.dataset.originId = String(origin.id);

      const title = document.createElementNS(svgNamespace, "title");
      title.textContent = `${origin.wayang_name} — ${origin.region}`;
      const outer = document.createElementNS(svgNamespace, "circle");
      outer.setAttribute("r", "13");
      outer.setAttribute("class", "origin-marker-ring");
      const inner = document.createElementNS(svgNamespace, "circle");
      inner.setAttribute("r", "5");
      inner.setAttribute("class", "origin-marker-center");
      marker.append(title, outer, inner);
      marker.addEventListener("click", () => selectOrigin(origin.id));
      marker.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectOrigin(origin.id);
        }
      });
      markerGroup.appendChild(marker);
    });
  }

  function getMarkerPositions() {
    const points = origins.map((origin) => ({
      origin,
      ...getOriginCoordinates(origin)
    }));
    const positions = new Map();
    const visited = new Set();
    const nearbyDistance = 38;

    points.forEach((point, index) => {
      if (visited.has(index)) return;
      const component = [];
      const queue = [index];
      visited.add(index);

      while (queue.length) {
        const currentIndex = queue.shift();
        component.push(points[currentIndex]);
        points.forEach((candidate, candidateIndex) => {
          if (visited.has(candidateIndex)) return;
          const current = points[currentIndex];
          const distance = Math.hypot(candidate.actualX - current.actualX, candidate.actualY - current.actualY);
          if (distance <= nearbyDistance) {
            visited.add(candidateIndex);
            queue.push(candidateIndex);
          }
        });
      }

      if (component.length === 1) {
        const only = component[0];
        positions.set(only.origin.id, { x: only.actualX, y: only.actualY, actualX: only.actualX, actualY: only.actualY });
        return;
      }

      component.sort((a, b) => a.origin.wayang_name.localeCompare(b.origin.wayang_name, "id"));
      const centerX = component.reduce((sum, item) => sum + item.actualX, 0) / component.length;
      const centerY = component.reduce((sum, item) => sum + item.actualY, 0) / component.length;
      const radius = Math.max(18, component.length * 7);
      component.forEach((item, itemIndex) => {
        const angle = itemIndex * (Math.PI * 2 / component.length);
        positions.set(item.origin.id, {
          x: centerX + Math.cos(angle) * radius,
          y: centerY + Math.sin(angle) * radius,
          actualX: item.actualX,
          actualY: item.actualY
        });
      });
    });

    return positions;
  }

  function renderOriginList() {
    const list = document.getElementById("map-origin-list");
    list.replaceChildren();

    if (!origins.length) {
      list.appendChild(makeElement("p", "map-list-empty", "Entri daerah akan tampil di sini."));
      return;
    }

    origins.forEach((origin) => {
      const button = makeElement("button", "map-origin-chip");
      button.type = "button";
      button.classList.toggle("selected", origin.id === selectedOriginId);
      button.setAttribute("aria-pressed", String(origin.id === selectedOriginId));
      button.append(
        makeElement("strong", "", origin.wayang_name),
        makeElement("span", "", `${origin.region}, ${origin.province}`)
      );
      button.addEventListener("click", () => selectOrigin(origin.id));
      list.appendChild(button);
    });
  }

  function renderEmptyDetail() {
    const detail = document.getElementById("map-origin-detail");
    detail.replaceChildren();
    const content = makeElement("div", "map-detail-empty");
    content.append(
      makeElement("span", "map-detail-mark", "✦"),
      makeElement("h2", "", "Pilih penanda wayang"),
      makeElement("p", "", "Informasi tokoh dan daerah asal akan tampil di sini.")
    );
    detail.appendChild(content);
  }

  function renderOriginDetail(origin) {
    const detail = document.getElementById("map-origin-detail");
    detail.replaceChildren();
    const imageUrl = safeImageUrl(origin.image_url);

    if (imageUrl) {
      const image = makeElement("img", "map-detail-image");
      image.src = imageUrl;
      image.alt = `Wayang dari ${origin.region}`;
      image.loading = "lazy";
      image.addEventListener("error", () => {
        image.replaceWith(makeElement("div", "map-detail-image-fallback", "Gambar tidak dapat dimuat."));
      }, { once: true });
      detail.appendChild(image);
    } else {
      detail.appendChild(makeElement("div", "map-detail-image-fallback", "Wayang Nusantara"));
    }

    const body = makeElement("div", "map-detail-body");
    body.append(
      makeElement("p", "forum-eyebrow", origin.island),
      makeElement("h2", "", origin.wayang_name),
      makeElement("p", "map-detail-location", `${origin.region}, ${origin.province}`),
      makeElement("p", "map-detail-description", origin.description)
    );

    if (canManageOrigins) {
      const editButton = makeElement("button", "map-secondary", "Edit informasi");
      editButton.type = "button";
      editButton.addEventListener("click", () => editOrigin(origin));
      body.appendChild(editButton);
    }
    detail.appendChild(body);
  }

  function selectOrigin(id) {
    selectedOriginId = id;
    renderOrigins();
  }

  function bindMap() {
    const map = document.getElementById("wayang-map");
    map.addEventListener("click", (event) => {
      if (!canManageOrigins || event.target.closest(".origin-marker")) return;
      const screenMatrix = map.getScreenCTM();
      if (!screenMatrix) return;
      const point = map.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const mapPoint = point.matrixTransform(screenMatrix.inverse());
      document.getElementById("origin-map-x").value = Math.max(0, Math.min(100, mapPoint.x / 10)).toFixed(1);
      document.getElementById("origin-map-y").value = Math.max(0, Math.min(100, mapPoint.y / 5)).toFixed(1);
      document.getElementById("map-editor-status").textContent = "Posisi penanda diperbarui.";
    });
  }

  function bindEditor() {
    document.getElementById("map-origin-form").addEventListener("submit", saveOrigin);
    document.getElementById("origin-image").addEventListener("change", previewOriginImage);
    document.getElementById("map-origin-cancel").addEventListener("click", resetEditor);
  }

  function previewOriginImage(event) {
    const file = event.currentTarget.files?.[0];
    const preview = document.getElementById("origin-image-preview");
    const message = document.getElementById("map-editor-status");
    clearImagePreview();
    message.textContent = "";
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      event.currentTarget.value = "";
      message.textContent = "Pilih gambar PNG, JPG, atau WebP yang valid.";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      event.currentTarget.value = "";
      message.textContent = "Ukuran gambar maksimal 3 MB.";
      return;
    }

    imagePreviewUrl = URL.createObjectURL(file);
    preview.src = imagePreviewUrl;
    preview.hidden = false;
  }

  function clearImagePreview() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    imagePreviewUrl = null;
    const preview = document.getElementById("origin-image-preview");
    preview.removeAttribute("src");
    preview.hidden = true;
  }

  function editOrigin(origin) {
    const coordinates = getOriginCoordinates(origin);
    editingOriginId = origin.id;
    document.getElementById("origin-name").value = origin.wayang_name;
    document.getElementById("origin-province").value = origin.province;
    document.getElementById("origin-region").value = origin.region;
    document.getElementById("origin-island").value = origin.island;
    document.getElementById("origin-description").value = origin.description;
    document.getElementById("origin-map-x").value = coordinates.mapX;
    document.getElementById("origin-map-y").value = coordinates.mapY;
    document.getElementById("origin-image").value = "";
    document.getElementById("map-origin-submit").textContent = "Simpan perubahan";
    document.getElementById("map-origin-cancel").hidden = false;
    document.getElementById("map-editor-status").textContent = `Mengedit ${origin.wayang_name}.`;
    document.getElementById("map-editor").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetEditor() {
    editingOriginId = null;
    document.getElementById("map-origin-form").reset();
    document.getElementById("map-origin-submit").textContent = "Tambahkan wayang";
    document.getElementById("map-origin-cancel").hidden = true;
    document.getElementById("map-editor-status").textContent = "";
    clearImagePreview();
  }

  function imageExtension(type) {
    return type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "webp";
  }

  async function saveOrigin(event) {
    event.preventDefault();
    if (!supabase || !session || !canManageOrigins) {
      document.getElementById("map-editor-status").textContent = "Akses developer dengan debug diperlukan untuk menyimpan data.";
      return;
    }

    const submit = document.getElementById("map-origin-submit");
    const status = document.getElementById("map-editor-status");
    const file = document.getElementById("origin-image").files?.[0];
    if (file && (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024)) {
      status.textContent = "Pilih gambar PNG, JPG, atau WebP yang valid dengan ukuran maksimal 3 MB.";
      return;
    }

    const current = origins.find((origin) => origin.id === editingOriginId);
    let uploadedPath = null;
    let imageUrl = current?.image_url || null;
    const formData = {
      wayang_name: document.getElementById("origin-name").value.trim(),
      province: document.getElementById("origin-province").value.trim(),
      region: document.getElementById("origin-region").value.trim(),
      island: document.getElementById("origin-island").value.trim(),
      description: document.getElementById("origin-description").value.trim(),
      map_x: Number(document.getElementById("origin-map-x").value),
      map_y: Number(document.getElementById("origin-map-y").value),
      updated_at: new Date().toISOString()
    };

    submit.disabled = true;
    status.textContent = file ? "Mengunggah gambar dan menyimpan informasi…" : "Menyimpan informasi…";
    try {
      if (file) {
        const imagePath = `${session.user.id}/${crypto.randomUUID()}.${imageExtension(file.type)}`;
        const { error: uploadError } = await supabase.storage
          .from("wayang-origin-images")
          .upload(imagePath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        uploadedPath = imagePath;
        imageUrl = supabase.storage.from("wayang-origin-images").getPublicUrl(imagePath).data.publicUrl;
      }

      const record = {
        ...formData,
        image_url: imageUrl
      };
      let saveResult;
      if (editingOriginId) {
        saveResult = await supabase.from("wayang_origins").update(record).eq("id", editingOriginId);
      } else {
        const slug = `${formData.wayang_name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${crypto.randomUUID().slice(0, 8)}`;
        saveResult = await supabase.from("wayang_origins").insert({
          ...record,
          slug,
          created_by: session.user.id
        });
      }
      if (saveResult.error) throw saveResult.error;

      status.textContent = "Informasi wayang berhasil disimpan.";
      resetEditor();
      await loadOrigins();
      if (uploadedPath) selectedOriginId = origins.find((origin) => origin.image_url === imageUrl)?.id || selectedOriginId;
      renderOrigins();
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from("wayang-origin-images").remove([uploadedPath]);
        if (cleanupError) console.error("Gambar yatim tidak dapat dibersihkan setelah penyimpanan gagal.", cleanupError);
      }
      status.textContent = `Gagal menyimpan informasi: ${error.message}`;
      console.error("Gagal menyimpan entri asal wayang.", error);
    } finally {
      submit.disabled = false;
    }
  }

  initialize();
})();
