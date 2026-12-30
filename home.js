(() => {
  const home = document.getElementById("homeScreen");
  const panel = document.getElementById("roomsPanel");
  const nav = document.getElementById("roomsNav");
  window.showHome = () => {
    home.hidden = false; panel.hidden = true; nav.hidden = true;
    document.body.classList.add("home-active");
    window.scrollTo(0, 0);
  };
  window.showRooms = () => {
    home.hidden = true; panel.hidden = false; nav.hidden = false;
    document.body.classList.remove("home-active");
    window.scrollTo(0, 0);
  };
  window.openHomeDialog = id => {
    if (id === "settingsDialog") {
      document.getElementById("playerNameInput").value = localStorage.getItem("giro-player-name") || "";
    }
    if (id === "connectDialog") {
      document.getElementById("joinFeedback").textContent = "";
      document.getElementById("joinCode").value = "";
    }
    document.getElementById(id).showModal();
  };
  window.closeHomeDialog = id => document.getElementById(id).close();
  document.getElementById("settingsForm").addEventListener("submit", event => {
    event.preventDefault();
    const input = document.getElementById("playerNameInput");
    const name = input.value.trim();
    if (name.length < 2) { input.setCustomValidity("Digite pelo menos dois caracteres."); input.reportValidity(); return; }
    localStorage.setItem("giro-player-name", name);
    window.closeHomeDialog("settingsDialog");
  });
  document.getElementById("playerNameInput").addEventListener("input", event => event.target.setCustomValidity(""));
  document.getElementById("connectForm").addEventListener("submit", async event => {
    event.preventDefault();
    const code = document.getElementById("joinCode").value.trim().toUpperCase();
    const feedback = document.getElementById("joinFeedback");
    if (!/^[A-Z0-9_-]{6}$/.test(code)) { feedback.textContent = "Digite os 6 caracteres do código."; return; }
    if (!window.joinRoomByCode) { feedback.textContent = "Firebase indisponível. Tente novamente."; return; }
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    try {
      const result = await window.joinRoomByCode(code);
      if (!result.ok) { feedback.textContent = result.message; return; }
      window.closeHomeDialog("connectDialog");
      window.showRooms();
    } catch {
      feedback.textContent = "Não foi possível conectar à sala. Tente novamente.";
    } finally { if (submit) submit.disabled = false; }
  });
})();
