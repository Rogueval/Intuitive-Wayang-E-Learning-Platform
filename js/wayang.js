// Skrip khusus halaman Wayang (wayang.html). Hanya diedit oleh pengerja bagian Wayang.

// Skrip khusus halaman Wayang (wayang.html). Hanya diedit oleh pengerja bagian Wayang.

// Skrip khusus halaman Wayang (wayang.html). Hanya diedit oleh pengerja bagian Wayang.
(function () {
  var tabs = document.querySelectorAll(".wy-tab");
  var sections = document.querySelectorAll(".wy-sec[data-group]");

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      var filter = tab.getAttribute("data-filter");

      tabs.forEach(function (item) {
        item.classList.toggle("is-active", item === tab);
      });

      sections.forEach(function (sec) {
        var group = sec.getAttribute("data-group");
        sec.hidden = filter !== "semua" && group !== filter;
      });
    });
  });

  var notes = {
    yudhistira:
      "Yudhistira mengajarkan keteguhan pada kejujuran dan keadilan; kemenangan sejati tidak diraih dengan mengorbankan prinsip moral.",
    bima:
      "Bima menunjukkan bahwa keberanian dan ketegasan paling bermakna ketika dipakai melindungi yang lemah serta menjaga amanah.",
    arjuna:
      "Arjuna menggambarkan pentingnya fokus, disiplin batin, dan kebijaksanaan agar kepiawaian tidak berubah menjadi kesombongan.",
    nakula:
      "Nakula mengingatkan nilai kerendahan hati, ketertiban, dan kepedulian nyata dalam merawat keharmonisan bersama.",
    sadewa:
      "Sadewa meneladankan ketenangan berpikir, kecermatan mengambil sikap, dan menjaga kepercayaan dengan penuh tanggung jawab."
  };

  var chars = document.querySelectorAll(".wy-char[data-char]");
  var detailBox = document.getElementById("wy-char-detail");

  function selectChar(card) {
    var key = card.getAttribute("data-char");
    if (!notes[key] || !detailBox) return;

    chars.forEach(function (item) {
      item.classList.toggle("is-selected", item === card);
    });

    var title = card.querySelector("h4") ? card.querySelector("h4").textContent : key;
    detailBox.innerHTML = "<strong>" + title + ":</strong> " + notes[key];
  }

  chars.forEach(function (card) {
    card.addEventListener("click", function () {
      selectChar(card);
    });
    card.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectChar(card);
      }
    });
  });
})();
