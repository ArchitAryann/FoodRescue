(function () {
  const history = [];

  const toggle = document.getElementById("chatToggle");
  const box = document.getElementById("chatBox");
  const messages = document.getElementById("chatMessages");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");

  toggle.addEventListener("click", function () {
    box.classList.toggle("open");
  });

  function addMessage(text, who) {
    const div = document.createElement("div");
    div.className = "chat-msg " + who;
    div.textContent = text; // textContent keeps it safe from HTML injection
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    return div;
  }

  addMessage("Hi! Ask me anything about how FoodRescue works.", "bot");

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    addMessage(text, "user");
    history.push({ role: "user", content: text });

    const thinking = addMessage("Typing...", "bot");

    try {
      const apiBase = (window.FOODRESCUE_API_BASE || "").replace(/\/+$/, "");
      const res = await fetch(apiBase + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      const data = await res.json();
      thinking.textContent = data.reply;
      history.push({ role: "assistant", content: data.reply });
    } catch (err) {
      thinking.textContent = "Network error. Is the server running?";
      history.pop(); // remove the unanswered question
    }
  });
})();