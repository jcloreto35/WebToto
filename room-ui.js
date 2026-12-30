(() => {
  const form = document.getElementById("createForm");
  const feedback = document.getElementById("roomFeedback");
  const submit = document.getElementById("roomSubmit");
  window.roomClientReady = false;
  window.roomFeedback = (message = "", kind = "error", action = null) => {
    feedback.textContent = message;
    feedback.dataset.kind = kind;
    feedback.hidden = !message;
    if (action) {
      const link = document.createElement("a");
      link.href = action.url; link.target = "_blank"; link.rel = "noopener noreferrer";
      link.textContent = action.label; link.style.display = "block";
      link.style.marginTop = "6px"; link.style.textDecoration = "underline";
      feedback.appendChild(link);
    }
  };
  window.roomSubmitting = busy => {
    submit.disabled = busy;
    submit.textContent = busy ? "Criando sala…" : "Criar sala →";
  };
  window.openModal = () => {
    document.getElementById("modalback").classList.add("open");
    document.getElementById("roomName").focus();
  };
  window.closeModal = () => document.getElementById("modalback").classList.remove("open");
  document.getElementById("privateRoom").addEventListener("change", event => {
    document.getElementById("passwrap").classList.toggle("visible", event.target.checked);
    document.getElementById("roomPassword").required = event.target.checked;
  });
  form.addEventListener("submit", event => {
    if (!window.roomClientReady) {
      event.preventDefault();
      window.roomFeedback("O serviço Firebase ainda não carregou. Confira a conexão e recarregue a página.");
    }
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") window.closeModal(); });
})();
