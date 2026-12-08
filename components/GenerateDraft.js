import { $, make, roles, loadTeams, fillSelect } from "./Storage.js";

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

        <p id="generate-status" class="muted"></p>

      </form>
    </main>

    <dialog id="opponent-dialog">

      <form id="opponent-form">

        <h2>Assign Enemy Team Roles</h2>

        <div id="opponent-role-list"></div>

        <p id="opponent-error" class="error"></p>

        <div class="actions">

          <button id="cancel-opponents" type="button">
            Cancel
          </button>

          <button class="primary" type="submit">
            Confirm & Generate Draft
          </button>

        </div>

      </form>

    </dialog>
  `;

  const teams = loadTeams();

  let opponentData = null;

  fillSelect(
    $("draft-team"),
    [
      ["", "Select team"],
      ...teams.map(t => [t.id, t.name])
    ]
  );


  function assignRoles() {
    const container = $("opponent-role-list");

    container.replaceChildren();

    $("opponent-error").textContent = "";

    opponentData.players.forEach((player, index) => {

      const row = make("div", "", "opponent-role-row");

      const name = make(
        "label",
        player.game_name + "#" + player.tagline
      );

      const select = make("select");

      select.id = "opponent-role-" + index;
      select.required = true;

      name.htmlFor = select.id;

      fillSelect(select, [
        ["", "Select Position"],
        ...roles.map(role => [role, role])
      ]);

      row.append(name, select);

      container.append(row);
    });

    $("opponent-dialog").showModal();
  }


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
        throw new Error(data.error);
      }

      if (
        !Array.isArray(data.players) ||
        data.players.length !== 5 ||
        data.players.some(player => player.error)
      ) {
        throw new Error(
          "Unable to retrieve all five opponent profiles."
        );
      }

      opponentData = data;

      status.textContent = "Assign opponent roles.";

      assignRoles();

    } catch (error) {
      status.textContent = error.message;

    } finally {
      button.disabled = false;
    }
  });


  $("cancel-opponents").addEventListener("click", () => {
    $("opponent-dialog").close();
    $("generate-status").textContent = "";
  });


  $("opponent-form").addEventListener("submit", event => {
    event.preventDefault();

    const assignedRoles = opponentData.players.map(
      (player, index) => $("opponent-role-" + index).value
    );

    if (
      assignedRoles.some(role => !roles.includes(role)) ||
      new Set(assignedRoles).size !== 5
    ) {
      $("opponent-error").textContent =
        "Each player must have a unique position.";

      return;
    }

    // Assign positions to the original OP.GG data
    opponentData.players.forEach((player, index) => {
      player.role = assignedRoles[index];
    });

    // Sort players by position
    opponentData.players.sort(
      (a, b) => roles.indexOf(a.role) - roles.indexOf(b.role)
    );

    // Create an enemy team profile
    const enemyTeam = {
      id: "opponent",
      name: "Enemy Team",

      players: opponentData.players.map(player => ({
        name: player.game_name + "#" + player.tagline,

        role: player.role,

        style: "",

        champions: (player.most_champions || []).map(champion => ({
          name: champion.name,
          comfort: null,
          play: champion.play,
          win_rate: champion.win_rate
        }))
      }))
    };

    // Add team profile to existing opponent data
    opponentData.team_profile = enemyTeam;

    // Save to localStorage
    localStorage.setItem(
      "draft-assistant-opponent-data",
      JSON.stringify(opponentData)
    );

    // Navigate to draft result
    const params = new URLSearchParams({
      page: "draft",
      team: $("draft-team").value,
      style: $("draft-style").value,
      side: $("draft-side").value
    });

    location.href = "index.html?" + params.toString();
  });
}