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

        <div id="team-tabs"
             class="team-tabs"
             aria-label="Teams">
        </div>

        <button id="manage-team" type="button">
          Add Team
        </button>

      </div>

      <h2 id="team-title"></h2>

      <section class="team-opgg-sync">
        <label for="team-opgg-link">
          Your team’s OP.GG multisearch link
        </label>

        <input type="url"
               id="team-opgg-link"
               placeholder="https://op.gg/lol/multisearch/na?summoners=...">

        <button id="sync-team-opgg" type="button">
          Import / Refresh Stats
        </button>

        <p id="team-sync-status"
           class="muted"
           role="status"
           aria-live="polite">
        </p>
      </section>

      <div id="player-list" class="player-list"></div>

    </main>

    <dialog id="team-dialog">

      <form id="team-form">

        <h2>Add Team</h2>

        <label for="new-team">New team name</label>

        <input id="new-team"
               maxlength="60"
               placeholder="Enter team name"
               required>

        <div class="actions">

          <button type="button" data-close>
            Cancel
          </button>

          <button class="primary" type="submit">
            Add Team
          </button>

        </div>

      </form>

    </dialog>

    <dialog id="team-sync-dialog">

      <form id="team-sync-form">

        <h2>Assign Your Team’s OP.GG Accounts</h2>

        <div id="team-sync-role-list"></div>

        <p id="team-sync-error" class="error" role="alert"></p>

        <div class="actions">

          <button type="button" data-close>
            Cancel
          </button>

          <button class="primary" type="submit">
            Import Stats
          </button>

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

        <p class="muted">
          Import seasonal games, champion games, and win rates from the
          team OP.GG link. Set comfort manually for each champion.
        </p>

        <div class="pool-heading"
             style="grid-template-columns: minmax(0,1fr) 80px 40px">

          <strong>Champion</strong>

          <strong>Comfort (1–10)</strong>

          <span></span>

        </div>

        <div id="champion-inputs"></div>

        <button id="add-champion" type="button">
          + Add Champion
        </button>

        <p id="player-error"
           class="error"
           role="alert">
        </p>

        <div class="actions">

          <button id="remove-player"
                  class="danger"
                  type="button"
                  hidden>

            Remove Player

          </button>

          <button type="button" data-close>
            Cancel
          </button>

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
  let importedTeamData = null;

  const playerDialog = $("player-dialog");

  const teamDialog = $("team-dialog");

  const teamSyncDialog = $("team-sync-dialog");


  function selectTeam(id) {

    selectedTeam = teams.find(
      t => t.id === id
    ) || teams[0];

    renderTeams();
  }


  function renderTeams() {

    $("team-tabs").replaceChildren();

    teams.forEach(team => {

      const tab = button(

        team.name,

        () => selectTeam(team.id),

        team.id === selectedTeam.id
          ? "selected"
          : ""

      );

      tab.setAttribute(
        "aria-pressed",
        String(team.id === selectedTeam.id)
      );

      $("team-tabs").append(tab);
    });

    $("team-title").textContent = selectedTeam.name;

    $("team-opgg-link").value =
      selectedTeam.opgg_link || "";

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

        make(
          "p",
          "Season games: " + (player?.season_games ?? "—")
        ),

        button(

          player
            ? "Edit Player Profile"
            : "Add Player Profile",

          () => openPlayer(player, role)

        )
      );

      const table = make("table");

      const header = table.createTHead().insertRow();

      header.append(

        make("th", "Champion"),

        make("th", "Comfort level"),

        make("th", "Games"),

        make("th", "Win rate")

      );

      const tbody = table.createTBody();

      const pool = player?.champions?.length
        ? player.champions
        : [{ name: "—", comfort: "—" }];

      pool.forEach(champion => {

        const row = tbody.insertRow();

        row.append(

          make("td", champion.name),

          make(
            "td",
            champion.comfort == null
              ? "Set"
              : String(champion.comfort)
          ),

          make("td", String(champion.play ?? "—")),

          make(
            "td",
            champion.win_rate == null
              ? "—"
              : champion.win_rate + "%"
          )
        );
      });

      const championList = make(
        "div",
        "",
        "champion-list"
      );

      championList.append(table);

      card.append(details, championList);

      $("player-list").append(card);
    });
  }


  function addChampionRow(champion = {}) {

    const row = make(
      "div",
      "",
      "champion-input"
    );

    row.style.gridTemplateColumns =
      "minmax(0,1fr) 80px 40px";

    const name = make("input");

    name.placeholder = "Champion name";

    name.maxLength = 60;

    name.setAttribute(
      "aria-label",
      "Champion name"
    );

    name.value = champion.name || "";


    const comfort = make("input");

    comfort.type = "number";

    comfort.min = 1;

    comfort.max = 10;

    comfort.step = 1;

    comfort.placeholder = "1–10";

    comfort.setAttribute(
      "aria-label",
      "Champion comfort level"
    );

    comfort.value = champion.comfort ?? "";


    const remove = button(
      "×",
      () => row.remove()
    );

    remove.setAttribute(
      "aria-label",
      "Remove champion"
    );

    row.append(
      name,
      comfort,
      remove
    );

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

    teamDialog.showModal();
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


  $("add-champion").addEventListener("click", () => {

    addChampionRow();
  });

  $("sync-team-opgg").addEventListener("click", async () => {

    const link = $("team-opgg-link").value.trim();

    if (!link) {

      $("team-sync-status").textContent =
        "Enter your team’s OP.GG multisearch link.";

      return;
    }

    const syncButton = $("sync-team-opgg");

    syncButton.disabled = true;

    $("team-sync-status").textContent =
      "Retrieving your team’s OP.GG data...";

    try {

      const response = await fetch("/api/opponents", {

        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({ link })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to retrieve OP.GG data.");
      }

      if (
        !Array.isArray(data.players) ||
        data.players.length !== 5 ||
        data.players.some(player => player.error)
      ) {
        throw new Error(
          "Unable to retrieve all five player profiles."
        );
      }

      const invalidPlayer = data.players.find(player =>
        !Number.isInteger(player.season_games) ||
        player.season_games < 0 ||
        !Array.isArray(player.most_champions) ||
        !player.most_champions.length ||
        player.most_champions.some(champion =>
          !champion.name ||
          !Number.isInteger(champion.play) ||
          champion.play < 0 ||
          (
            champion.win_rate != null &&
            (
              !Number.isFinite(champion.win_rate) ||
              champion.win_rate < 0 ||
              champion.win_rate > 100
            )
          )
        )
      );

      if (invalidPlayer) {
        throw new Error(
          "OP.GG did not provide complete seasonal champion statistics for " +
          invalidPlayer.game_name + "."
        );
      }

      importedTeamData = data;

      $("team-sync-role-list").replaceChildren();

      $("team-sync-error").textContent = "";

      data.players.forEach((player, index) => {

        const row = make(
          "div",
          "",
          "opponent-role-row"
        );

        const info = make("div");

        const accountName =
          player.game_name + "#" + player.tagline;

        const label = make("label", accountName);

        const games = make(
          "p",
          "Season games: " + player.season_games,
          "muted"
        );

        const select = make("select");

        select.id = "team-sync-role-" + index;

        select.required = true;

        label.htmlFor = select.id;

        fillSelect(select, [
          ["", "Select Position"],
          ...roles.map(role => [role, role])
        ]);

        info.append(label, games);

        row.append(info, select);

        $("team-sync-role-list").append(row);
      });

      teamSyncDialog.showModal();

    } catch (error) {

      $("team-sync-status").textContent = error.message;

    } finally {

      syncButton.disabled = false;
    }
  });


  $("team-sync-form").addEventListener("submit", event => {

    event.preventDefault();

    const assignments = importedTeamData.players.map(
      (player, index) => ({
        player,
        role: $("team-sync-role-" + index).value
      })
    );

    const assignedRoles = assignments.map(
      assignment => assignment.role
    );

    if (
      new Set(assignedRoles).size !== roles.length ||
      assignedRoles.some(role => !roles.includes(role))
    ) {
      $("team-sync-error").textContent =
        "Assign each OP.GG account to a different position.";

      return;
    }

    selectedTeam.players = assignments.map(
      ({ player, role }) => {

        const existing = selectedTeam.players.find(
          profile => profile.role === role
        );

        const previousChampions = new Map(
          (existing?.champions || []).map(champion => [
            String(champion.name)
              .toLowerCase()
              .replace(/[^a-z0-9]/g, ""),
            champion
          ])
        );

        const champions = player.most_champions.map(champion => {

          const key = champion.name
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

          const previous = previousChampions.get(key);

          return {
            name: champion.name,
            comfort: previous?.comfort ?? null,
            play: champion.play,
            win_rate: champion.win_rate
          };
        });

        return {
          name: existing?.name ||
            (player.game_name + "#" + player.tagline),
          role,
          style: existing?.style || "",
          season_games: player.season_games,
          most_played_champion:
            player.most_played_champion ||
            champions[0]?.name ||
            null,
          champions
        };
      }
    );

    selectedTeam.opgg_link = $("team-opgg-link").value.trim();

    saveTeams(teams);

    renderTeams();

    const needsComfort = selectedTeam.players.some(player =>
      player.champions.some(champion => champion.comfort == null)
    );

    $("team-sync-status").textContent = needsComfort
      ? "Stats imported. Set comfort (1–10) for new champions marked “Set” before generating a draft."
      : "OP.GG stats imported for all five players.";

    teamSyncDialog.close();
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

      return error(
        "Enter a player name and position."
      );
    }

    for (const row of $("champion-inputs").children) {

      const [
        championInput,
        comfortInput
      ] = row.querySelectorAll("input");

      const championName = championInput.value.trim();

      const comfort = Number(comfortInput.value);

      if (
        !championName &&
        !comfortInput.value
      ) {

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
          c => c.name.toLowerCase() ===
            championName.toLowerCase()
        )
      ) {

        return error(
          "Each champion can only be added once per player."
        );
      }

      const previousChampion = editingPlayer?.champions?.find(
        champion => champion.name.toLowerCase() ===
          championName.toLowerCase()
      );

      champions.push({

        name: championName,

        comfort,

        play: previousChampion?.play ?? null,

        win_rate: previousChampion?.win_rate ?? null

      });
    }

    if (
      selectedTeam.players.some(
        p => p !== editingPlayer && p.role === role
      )
    ) {

      return error(
        "That position is already occupied."
      );
    }

    const player = {

      season_games: editingPlayer?.season_games ?? null,

      most_played_champion:
        editingPlayer?.most_played_champion ?? null,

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