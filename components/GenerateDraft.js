import { $, loadTeams, fillSelect } from "./Storage.js";

export default function renderGenerateDraft() {
  document.querySelector("main").outerHTML = `
    <main class="page">
      <h1>Generate Drafts</h1>

      <form id="draft-form" class="draft-form">

        <label for="draft-team">Select Team</label>
        <select id="draft-team" name="team" required></select>

        <label for="opponent-link">
          Enter Opponent OP.GG Link
        </label>

        <input type="url"
               id="opponent-link"
               name="opponent"
               required
               placeholder="https://op.gg/...">

        <label for="draft-style">Drafting Style</label>

        <select id="draft-style" name="style" required>
          <option value="">Select drafting style</option>
          <option>Comfort Picks</option>
          <option>Dive Composition</option>
          <option>Scaling</option>
          <option>Front-to-Back</option>
          <option>Pick / Skirmish</option>
          <option>Poke</option>
          <option>Split Push</option>
        </select>

        <label for="draft-side">Side Selection</label>

        <select id="draft-side" name="side" required>
          <option value="">Select side</option>
          <option value="blue">Blue Side</option>
          <option value="red">Red Side</option>
        </select>

        <button class="primary generate-button" type="submit">
          Generate
        </button>

        <p id="generate-status" class="muted" role="status" aria-live="polite"></p>
      </form>
    </main>
  `;

  const teams = loadTeams();

  fillSelect(
    $("draft-team"),
    [
      ["", "Select team"],
      ...teams.map(t => [t.id, t.name])
    ]
  );

  $("draft-form").addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("draft-form").querySelector(
      'button[type="submit"]'
    );
    const status = $("generate-status");

    button.disabled = true;
    status.textContent = "Retrieving opponent information...";

    try {
      const response = await fetch("/api/opponents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          link: $("opponent-link").value.trim()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        const message = data && typeof data.error === "string"
          ? data.error
          : "Unable to retrieve OP.GG data.";

        throw new Error(message);
      }

      if (!data || !Array.isArray(data.players)) {
        throw new Error("The server returned invalid opponent data.");
      }

      localStorage.setItem(
        "draft-assistant-opponent-data",
        JSON.stringify(data)
      );

      const params = new URLSearchParams({
        page: "draft",
        team: $("draft-team").value,
        style: $("draft-style").value,
        side: $("draft-side").value
      });

      location.href = "index.html?" + params.toString();
    } catch (error) {
      status.textContent = error instanceof Error
        ? error.message
        : "Unable to retrieve OP.GG data.";
      button.disabled = false;
    }
  });
}