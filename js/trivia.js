(function () {
  const config = window.SUPABASE_CONFIG || {};
  let supabase = null;
  let session = null;
  let activeBatch = null;
  let questions = [];
  let availableBatches = [];
  let batchRevision = 0;
  let developerAccessMessage = "";
  const guestAnswers = new Map();
  const submitting = new Set();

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
    document.getElementById("trivia-question-form").addEventListener("submit", addQuestion);
    if (!config.url || !config.anonKey || config.url.includes("YOUR_")) {
      setStatus("Konfigurasi Supabase belum tersedia. Isi js/supabase-config.js untuk memuat trivia.");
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
      supabase.auth.onAuthStateChange((_event, nextSession) => {
        window.setTimeout(async () => {
          if (session?.user?.id === nextSession?.user?.id) return;
          session = nextSession;
          guestAnswers.clear();
          await checkDeveloperAccess();
          await loadBatches();
        }, 0);
      });
      await checkDeveloperAccess();
      await loadBatches();
    } catch (error) {
      setStatus(`Trivia tidak dapat dimuat: ${error.message}. Pastikan pembaruan supabase-forum.sql sudah diterapkan.`);
      console.error("Gagal memuat trivia wayang.", error);
    }
  }

  function setStatus(message) {
    document.getElementById("trivia-status").textContent = message;
  }

  async function checkDeveloperAccess() {
    const editor = document.getElementById("trivia-editor");
    if (!session) {
      editor.hidden = true;
      return;
    }
    const { data, error } = await supabase
      .from("profiles")
      .select("is_developer")
      .eq("id", session.user.id)
      .maybeSingle();
    if (error) {
      developerAccessMessage = `Akses editor tidak dapat diperiksa: ${error.message}`;
      console.error("Gagal memeriksa hak editor trivia.", error);
      editor.hidden = true;
      return;
    }
    editor.hidden = data?.is_developer !== true;
    if (!editor.hidden) {
      const month = document.getElementById("trivia-question-month");
      const currentMonth = new Date();
      const monthValue = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}`;
      month.min = monthValue;
      month.value = monthValue;
    }
  }

  async function loadBatches() {
    let response;
    try {
      response = await supabase.rpc("list_wayang_trivia_batches");
    } catch (error) {
      setStatus(`Batch trivia tidak dapat dimuat: ${error.message}`);
      console.error("Gagal memuat batch trivia.", error);
      return;
    }
    const { data, error } = response;
    if (error) {
      setStatus(`Batch trivia tidak dapat dimuat: ${error.message}. Pastikan pembaruan supabase-forum.sql sudah diterapkan.`);
      console.error("Gagal memuat batch trivia.", error);
      return;
    }

    availableBatches = data || [];
    renderBatches(availableBatches);
    if (!availableBatches.length) {
      activeBatch = null;
      questions = [];
      document.getElementById("trivia-batch-title").textContent = "Belum ada batch trivia";
      document.getElementById("trivia-questions").replaceChildren(
        makeElement("p", "trivia-empty", "Pertanyaan baru akan muncul di sini setiap bulan.")
      );
      updateProgress();
      setStatus(`Belum ada batch trivia. Developer dapat menambahkan pertanyaan untuk bulan ini.${developerAccessMessage ? ` ${developerAccessMessage}` : ""}`);
      return;
    }

    const nextBatch = activeBatch && availableBatches.some((batch) => batch.batch_month === activeBatch)
      ? activeBatch
      : availableBatches[0].batch_month;
    if (await loadBatch(nextBatch)) {
      const progressNote = session
        ? "Jawaban akun tersimpan satu kali per pertanyaan."
        : "Jawaban tanpa login berlaku selama halaman terbuka.";
      setStatus(`${availableBatches.length} batch trivia tersedia. ${progressNote}${developerAccessMessage ? ` ${developerAccessMessage}` : ""}`);
    }
  }

  function renderBatches(batches) {
    const container = document.getElementById("trivia-batches");
    container.replaceChildren();
    batches.forEach((batch) => {
      const button = makeElement("button", "trivia-batch-button", `${formatMonth(batch.batch_month)} · ${batch.question_count}`);
      button.type = "button";
      button.classList.toggle("active", batch.batch_month === activeBatch);
      button.setAttribute("aria-pressed", String(batch.batch_month === activeBatch));
      button.addEventListener("click", () => loadBatch(batch.batch_month));
      container.appendChild(button);
    });
  }

  async function loadBatch(batchMonth) {
    const revision = ++batchRevision;
    activeBatch = batchMonth;
    questions = [];
    document.getElementById("trivia-batch-title").textContent = formatMonth(batchMonth);
    document.getElementById("trivia-progress").textContent = "";
    setStatus(`Memuat batch ${formatMonth(batchMonth)}…`);
    document.getElementById("trivia-questions").replaceChildren(
      makeElement("p", "trivia-empty", "Memuat pertanyaan…")
    );
    renderBatches(availableBatches);

    let response;
    try {
      response = await supabase.rpc("get_wayang_trivia_questions", {
        target_batch_month: batchMonth
      });
    } catch (error) {
      if (revision !== batchRevision) return false;
      document.getElementById("trivia-questions").replaceChildren(
        makeElement("p", "trivia-error", `Pertanyaan tidak dapat dimuat: ${error.message}`)
      );
      setStatus(`Pertanyaan tidak dapat dimuat: ${error.message}`);
      console.error("Gagal memuat pertanyaan trivia.", error);
      return false;
    }
    const { data, error } = response;
    if (revision !== batchRevision) return;
    if (error) {
      document.getElementById("trivia-questions").replaceChildren(
        makeElement("p", "trivia-error", `Pertanyaan tidak dapat dimuat: ${error.message}`)
      );
      console.error("Gagal memuat pertanyaan trivia.", error);
      setStatus(`Pertanyaan tidak dapat dimuat: ${error.message}`);
      return false;
    }

    questions = data || [];
    renderQuestions();
    return true;
  }

  function formatMonth(value) {
    return new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(`${value}T00:00:00Z`));
  }

  function answerFor(question) {
    if (question.answered_option !== null && question.answered_option !== undefined) {
      return {
        selected: question.answered_option,
        correct: question.correct_option,
        isCorrect: question.answered_correct,
        explanation: question.explanation,
        alreadyAnswered: question.answer_previously_saved === undefined
          ? true
          : question.answer_previously_saved
      };
    }
    return guestAnswers.get(question.question_id) || null;
  }

  function renderQuestions() {
    const container = document.getElementById("trivia-questions");
    container.replaceChildren();
    if (!questions.length) {
      container.appendChild(makeElement("p", "trivia-empty", "Belum ada pertanyaan di batch ini."));
      updateProgress();
      return;
    }
    questions.forEach((question, index) => {
      const card = makeElement("article", "trivia-question-card");
      card.appendChild(makeElement("p", "forum-eyebrow", `Pertanyaan ${index + 1}`));
      card.appendChild(makeElement("h3", "", question.question));
      const choices = makeElement("div", "trivia-choices");
      const answer = answerFor(question);
      const options = Array.isArray(question.options) ? question.options : [];
      options.forEach((option, optionIndex) => {
        const button = makeElement("button", "trivia-choice", option);
        button.type = "button";
        button.disabled = Boolean(answer) || submitting.has(question.question_id);
        if (answer && optionIndex === answer.correct) button.classList.add("trivia-choice-correct");
        if (answer && optionIndex === answer.selected && !answer.isCorrect) button.classList.add("trivia-choice-wrong");
        button.addEventListener("click", () => submitAnswer(question, optionIndex));
        choices.appendChild(button);
      });
      card.appendChild(choices);
      if (answer) {
        const result = makeElement(
          "p",
          answer.isCorrect ? "trivia-result trivia-result-correct" : "trivia-result trivia-result-wrong",
          answer.isCorrect ? "Benar!" : `Belum tepat. Jawaban benar: ${options[answer.correct] || "—"}`
        );
        card.appendChild(result);
        if (answer.alreadyAnswered) card.appendChild(makeElement("small", "trivia-saved-label", "Jawaban tersimpan untuk akun Anda."));
        card.appendChild(makeElement("p", "trivia-explanation", answer.explanation || ""));
      }
      container.appendChild(card);
    });
    updateProgress();
  }

  async function submitAnswer(question, selectedOption) {
    if (submitting.has(question.question_id)) return;
    submitting.add(question.question_id);
    renderQuestions();
    let response;
    try {
      response = await supabase.rpc("submit_wayang_trivia_answer", {
        target_question_id: question.question_id,
        target_selected_option: selectedOption
      });
    } catch (error) {
      submitting.delete(question.question_id);
      setStatus(`Jawaban tidak dapat diperiksa: ${error.message}`);
      console.error("Gagal memeriksa jawaban trivia.", error);
      renderQuestions();
      return;
    }
    const { data, error } = response;
    submitting.delete(question.question_id);
    if (error) {
      setStatus(`Jawaban tidak dapat diperiksa: ${error.message}`);
      console.error("Gagal memeriksa jawaban trivia.", error);
      renderQuestions();
      return;
    }
    const result = data?.[0];
    if (!result) {
      setStatus("Jawaban tidak dapat diperiksa karena server tidak mengembalikan hasil.");
      renderQuestions();
      return;
    }

    const answer = {
      selected: result.answered_option,
      correct: result.correct_option,
      isCorrect: result.is_correct,
      explanation: result.explanation,
      alreadyAnswered: result.already_answered
    };
    if (session) {
      question.answered_option = answer.selected;
      question.answered_correct = answer.isCorrect;
      question.correct_option = answer.correct;
      question.explanation = answer.explanation;
      question.answer_previously_saved = answer.alreadyAnswered;
    } else {
      guestAnswers.set(question.question_id, answer);
    }
    setStatus(answer.alreadyAnswered
      ? "Pertanyaan ini sudah pernah dijawab. Hasil tersimpan sebelumnya ditampilkan."
      : "Jawaban diperiksa.");
    renderQuestions();
  }

  function updateProgress() {
    const answered = questions.map((question) => answerFor(question)).filter(Boolean);
    const correct = answered.filter((answer) => answer.isCorrect).length;
    document.getElementById("trivia-progress").textContent = questions.length
      ? `${correct} benar · ${answered.length}/${questions.length} dijawab`
      : "";
  }

  async function addQuestion(event) {
    event.preventDefault();
    if (!session) {
      document.getElementById("trivia-editor-status").textContent = "Masuk dengan akun developer untuk menambahkan pertanyaan.";
      return;
    }
    const form = event.currentTarget;
    const submit = document.getElementById("trivia-question-submit");
    const status = document.getElementById("trivia-editor-status");
    const monthValue = document.getElementById("trivia-question-month").value;
    const options = [...document.querySelectorAll(".trivia-answer-input")].map((input) => input.value.trim());
    const correctOption = form.querySelector('input[name="trivia-correct-option"]:checked');
    if (!correctOption) {
      status.textContent = "Pilih jawaban yang benar sebelum menyimpan.";
      return;
    }
    submit.disabled = true;
    status.textContent = "Menambahkan pertanyaan…";

    let response;
    try {
      response = await supabase.rpc("add_wayang_trivia_question", {
        target_batch_month: `${monthValue}-01`,
        target_question: document.getElementById("trivia-question-text").value.trim(),
        target_options: options,
        target_correct_option: Number(correctOption.value),
        target_explanation: document.getElementById("trivia-question-explanation").value.trim()
      });
    } catch (error) {
      submit.disabled = false;
      status.textContent = `Pertanyaan tidak dapat ditambahkan: ${error.message}`;
      console.error("Gagal menambahkan pertanyaan trivia.", error);
      return;
    }
    const { error } = response;
    submit.disabled = false;
    if (error) {
      status.textContent = `Pertanyaan tidak dapat ditambahkan: ${error.message}`;
      console.error("Gagal menambahkan pertanyaan trivia.", error);
      return;
    }

    status.textContent = "Pertanyaan berhasil ditambahkan ke batch.";
    const selectedMonth = monthValue;
    form.reset();
    document.getElementById("trivia-question-month").value = selectedMonth;
    await loadBatches();
  }

  initialize();
})();
