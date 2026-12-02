import {
  roles,
  $,
  make,
  button,
  loadTeams,
  saveTeams,
  fillSelect
} from "./Storage.js";

export default function renderTeamProfile() {
  document.querySelector("main").outerHTML = `
    <main class="page" id="teams-page">
      <h1>Create Team Profile</h1>

      <div class="team-toolbar">
        <div id="team-tabs" class="team-tabs" aria-label="Teams"></div>

        <button id="manage-team" type="button">
          Add / Change Team
        </button>
      </div>

      <h2 id="team-title"></h2>

      <div id="player-list" class="player-list"></div>

      <button id="add-player" class="primary" type="button">
        + Add Player
      </button>
    </main>

    <dialog id="team-dialog">
      <form id="team-form">
        <h2>Add / Change Team</h2>

        <label for="existing-team">Select existing team</label>
        <select id="existing-team"></select>

        <button id="switch-team" type="button">
          Change Team
        </button>

        <hr>

        <label for="new-team">New team name</label>
        <input id="new-team"
               maxlength="60"
               placeholder="Enter team name"
               required>

        <div class="actions">
          <button type="button" data-close>Cancel</button>
          <button class="primary" type="submit">Add Team</button>
        </div>
      </form>
    </dialog>

    <dialog id="player-dialog">
      <form id="player-form">
        <h2 id="player-dialog-title">Add Player</h2>

        <label for="player-name">Player name</label>
        <input id="player-name"
               required
               maxlength="60"
               placeholder="Enter player name">

        <label for="player-role">Position</label>
        <select id="player-role" required></select>

        <label for="player-style">Playstyle</label>
        <input id="player-style"
               maxlength="100"
               placeholder="Enter playstyle">

        <div class="pool-heading">
          <strong>Champion</strong>
          <strong>Comfort level (1–10)</strong>
          <span></span>
        </div>

        <div id="champion-inputs"></div>

        <button id="add-champion" type="button">
          + Add Champion
        </button>

        <p id="player-error" class="error" role="alert"></p>

        <div class="actions">
          <button id="remove-player"
                  class="danger"
                  type="button"
                  hidden>
            Remove Player
          </button>

          <button type="button" data-close>Cancel</button>

          <button class="primary" type="submit">
            Save Player
          </button>
        </div>
      </form>
    </dialog>
  `;

  const teams = loadTeams();

  let selectedTeam = teams[0];
  let editingPlayer = null;

  const playerDialog = $("player-dialog");
  const teamDialog = $("team-dialog");

  function selectTeam(id) {
    selectedTeam = teams.find(t => t.id === id) || teams[0];
    renderTeams();
  }

  function renderTeams() {
    $("team-tabs").replaceChildren();

    teams.forEach(team => {
      const tab = button(
        team.name,
        () => selectTeam(team.id),
        team.id === selectedTeam.id ? "selected" : ""
      );

      tab.setAttribute(
        "aria-pressed",
        String(team.id === selectedTeam.id)
      );

      $("team-tabs").append(tab);
    });

    $("team-title").textContent = selectedTeam.name;
    $("player-list").replaceChildren();

    roles.forEach(role => {
      const player = selectedTeam.players.find(
        p => p.role === role
      );

      const card = make(
        "article",
        "",
        "player-card" + (player ? "" : " empty-card")
      );

      const details = make("div");

      details.append(
        make("h3", "Player: " + (player?.name || "—")),
        make("p", "Position: " + role),
        make("p", "Playstyle: " + (player?.style || "—")),

        button(
          player ? "Edit Player Profile" : "Add Player Profile",
          () => openPlayer(player, role)
        )
      );

      const table = make("table");
      const header = table.createTHead().insertRow();

      header.append(
        make("th", "Champion"),
        make("th", "Comfort level")
      );

      const tbody = table.createTBody();

      const pool = player?.champions?.length
        ? player.champions
        : [{ name: "—", comfort: "—" }];

      pool.forEach(champion => {
        const row = tbody.insertRow();

        row.append(
          make("td", champion.name),
          make("td", String(champion.comfort))
        );
      });

      card.append(details, table);
      $("player-list").append(card);
    });

    $("add-player").disabled =
      selectedTeam.players.length >= roles.length;
  }

  function addChampionRow(champion = {}) {
    const row = make("div", "", "champion-input");

    const name = make("input");

    name.placeholder = "Champion name";
    name.maxLength = 60;
    name.setAttribute("aria-label", "Champion name");
    name.value = champion.name || "";

    const comfort = make("input");

    comfort.type = "number";
    comfort.min = 1;
    comfort.max = 10;
    comfort.step = 1;
    comfort.placeholder = "1–10";
    comfort.setAttribute("aria-label", "Champion comfort level");
    comfort.value = champion.comfort ?? "";

    const remove = button("×", () => row.remove());

    remove.setAttribute("aria-label", "Remove champion");

    row.append(name, comfort, remove);

    $("champion-inputs").append(row);
  }

  function openPlayer(player, role) {
    editingPlayer = player || null;

    $("player-form").reset();

    $("player-dialog-title").textContent =
      player ? "Edit Player Profile" : "Add Player";

    $("player-name").value = player?.name || "";
    $("player-style").value = player?.style || "";

    const available = roles.filter(
      r => r === player?.role ||
        !selectedTeam.players.some(p => p.role === r)
    );

    fillSelect(
      $("player-role"),
      available.map(r => [r, r])
    );

    $("player-role").value =
      player?.role || role || available[0];

    $("champion-inputs").replaceChildren();

    (
      player?.champions?.length
        ? player.champions
        : [{}]
    ).forEach(addChampionRow);

    $("player-error").textContent = "";
    $("remove-player").hidden = !player;

    playerDialog.showModal();
  }

  $("manage-team").addEventListener("click", () => {
    $("team-form").reset();

    fillSelect(
      $("existing-team"),
      teams.map(t => [t.id, t.name])
    );

    $("existing-team").value = selectedTeam.id;

    teamDialog.showModal();
  });

  $("switch-team").addEventListener("click", () => {
    selectTeam($("existing-team").value);
    teamDialog.close();
  });

  $("team-form").addEventListener("submit", event => {
    event.preventDefault();

    const name = $("new-team").value.trim();

    if (!name) return;

    const team = {
      id: String(Date.now()) + "-" +
        Math.random().toString(36).slice(2),
      name,
      players: []
    };

    teams.push(team);

    saveTeams(teams);
    selectTeam(team.id);
    teamDialog.close();
  });

  $("add-player").addEventListener("click", () => {
    openPlayer(null);
  });

  $("add-champion").addEventListener("click", () => {
    addChampionRow();
  });

  $("player-form").addEventListener("submit", event => {
    event.preventDefault();

    const name = $("player-name").value.trim();
    const role = $("player-role").value;
    const style = $("player-style").value.trim();

    const champions = [];

    const error = message => {
      $("player-error").textContent = message;
    };

    if (!name || !roles.includes(role)) {
      return error("Enter a player name and position.");
    }

    for (const row of $("champion-inputs").children) {
      const [championInput, comfortInput] =
        row.querySelectorAll("input");

      const championName = championInput.value.trim();
      const comfort = Number(comfortInput.value);

      if (!championName && !comfortInput.value) {
        continue;
      }

      if (
        !championName ||
        !Number.isInteger(comfort) ||
        comfort < 1 ||
        comfort > 10
      ) {
        return error(
          "Enter a champion name and comfort level from 1 to 10."
        );
      }

      if (
        champions.some(
          c => c.name.toLowerCase() === championName.toLowerCase()
        )
      ) {
        return error(
          "Each champion can only be added once per player."
        );
      }

      champions.push({
        name: championName,
        comfort
      });
    }

    if (
      selectedTeam.players.some(
        p => p !== editingPlayer && p.role === role
      )
    ) {
      return error("That position is already occupied.");
    }

    const player = {
      name,
      role,
      style,
      champions
    };

    if (editingPlayer) {
      selectedTeam.players.splice(
        selectedTeam.players.indexOf(editingPlayer),
        1,
        player
      );
    } else {
      selectedTeam.players.push(player);
    }

    saveTeams(teams);
    renderTeams();
    playerDialog.close();
  });

  $("remove-player").addEventListener("click", () => {
    if (editingPlayer && confirm("Remove this player?")) {
      selectedTeam.players = selectedTeam.players.filter(
        p => p !== editingPlayer
      );

      saveTeams(teams);
      renderTeams();
      playerDialog.close();
    }
  });

  document.querySelectorAll("[data-close]").forEach(el => {
    el.addEventListener("click", () => {
      el.closest("dialog").close();
    });
  });

  renderTeams();
}