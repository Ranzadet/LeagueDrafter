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
               placeholder="https://op.gg/...">

        <label for="draft-style">Drafting Style</label>

        <select id="draft-style" name="style" required>
          <option value="">Select drafting style</option>
          <option>Balanced</option>
          <option>Comfort Picks</option>
          <option>Dive Composition</option>
          <option>Early Game</option>
          <option>Scaling</option>
          <option>Teamfight</option>
          <option>Pick / Skirmish</option>
          <option>Poke / Siege</option>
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

        <p class="muted">
          Frontend preview only — no live data or draft algorithm connected.
        </p>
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

  $("draft-form").addEventListener("submit", event => {
    event.preventDefault();

    const params = new URLSearchParams({
      page: "draft",
      team: $("draft-team").value,
      style: $("draft-style").value,
      side: $("draft-side").value
    });

    location.href = "index.html?" + params.toString();
  });
}