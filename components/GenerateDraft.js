import {
  $,
  make,
  roles,
  loadTeams,
  fillSelect
} from "./Storage.js";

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

        <p id="generate-status"
           class="muted"
           role="status"
           aria-live="polite">
        </p>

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

          <button id="confirm-opponents"
                  class="primary"
                  type="submit">

            Confirm & Generate Draft

          </button>

        </div>

      </form>

    </dialog>
  `;

  const teams = loadTeams();

  fillSelect(
    $("draft-team"),
    [
      ["", "Select team"],
      ...teams.map(t => [t.id, t.name])
    ]
  );

  let opponentData;


  $("draft-form").addEventListener("submit", async event => {

    event.preventDefault();

    const button = $("draft-form").querySelector(
      'button[type="submit"]'
    );

    const status = $("generate-status");

    const team = teams.find(
      t => t.id === $("draft-team").value
    );

    if (
      !team ||
      team.players.length !== 5 ||
      team.players.some(p => !p.champions.length)
    ) {

      status.textContent =
        "Complete all five player profiles and champion pools first.";

      return;
    }

    if (
      team.players.some(p =>
        p.season_games == null ||
        (p.season_games > 0 && !p.most_played_champion) ||
        p.champions.some(c =>
          c.play == null ||
          !Number.isInteger(c.comfort) ||
          c.comfort < 1 ||
          c.comfort > 10
        )
      )
    ) {

      status.textContent =
        "Import your team’s OP.GG stats and set comfort for any new champions first.";

      return;
    }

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

      if (
        !(response.headers.get("content-type") || "")
          .includes("application/json")
      ) {

        throw new Error(
          "Opponent API returned non-JSON data (HTTP " +
          response.status + ")."
        );
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      if (
        !Array.isArray(data.players) ||
        data.players.length !== 5 ||
        data.players.some(p => p.error)
      ) {

        throw new Error(
          "Unable to retrieve all five opponent profiles."
        );
      }

      // Validate automatically retrieved seasonal games
      const missingTotals = data.players.filter(player =>
        !Number.isInteger(player.season_games) ||
        player.season_games < 0
      );

      if (missingTotals.length > 0) {

        throw new Error(
          "Unable to retrieve total seasonal games for: " +
          missingTotals.map(
            p => p.game_name + "#" + p.tagline
          ).join(", ")
        );
      }

      opponentData = data;

      $("opponent-role-list").replaceChildren();

      $("opponent-error").textContent = "";

      // Create opponent role assignment dialog
      data.players.forEach((player, index) => {

        const row = make(
          "div",
          "",
          "opponent-role-row"
        );

        const info = make("div");

        const label = make(
          "label",
          player.game_name + "#" + player.tagline
        );

        const games = make(
          "p",
          "Season games: " + player.season_games,
          "muted"
        );

        const select = make("select");

        select.id = "opponent-role-" + index;

        select.required = true;

        label.htmlFor = select.id;

        fillSelect(select, [
          ["", "Select Position"],
          ...roles.map(r => [r, r])
        ]);

        info.append(label, games);

        row.append(info, select);

        $("opponent-role-list").append(row);
      });

      status.textContent = "Assign opponent roles.";

      $("opponent-dialog").showModal();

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


  $("opponent-form").addEventListener("submit", async event => {

    event.preventDefault();

    const assigned = opponentData.players.map(
      (p, i) => $("opponent-role-" + i).value
    );

    if (
      new Set(assigned).size !== 5 ||
      assigned.some(r => !roles.includes(r))
    ) {

      $("opponent-error").textContent =
        "Each opponent must have a unique position.";

      return;
    }

    // Assign roles and sort players by position
    const players = opponentData.players.map(
      (p, i) => ({
        ...p,
        role: assigned[i]
      })
    ).sort(
      (a, b) => roles.indexOf(a.role) - roles.indexOf(b.role)
    );

    // Create enemy team profile
    const enemyTeam = {

      id: "opponent",

      name: "Enemy Team",

      players: players.map(player => ({

        name: player.game_name + "#" + player.tagline,

        role: player.role,

        style: "",

        season_games: player.season_games,

        most_played_champion:
          player.most_champions?.[0]?.name ?? null,

        champions: (player.most_champions || []).map(
          champion => ({

            name: champion.name,

            comfort: null,

            play: champion.play,

            win_rate: champion.win_rate

          })
        )
      }))
    };

    const team = teams.find(
      t => t.id === $("draft-team").value
    );

    const style = $("draft-style").value;

    const side = $("draft-side").value;

    const button = $("confirm-opponents");

    button.disabled = true;

    $("cancel-opponents").disabled = true;

    $("opponent-error").textContent =
      "Calculating picks and bans...";

    try {

      const response = await fetch("/api/draft", {

        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({

          our_team: team,

          enemy_team: enemyTeam,

          style,

          side

        })
      });

      if (
        !(response.headers.get("content-type") || "")
          .includes("application/json")
      ) {

        throw new Error(
          "Draft API returned non-JSON data (HTTP " +
          response.status + ")."
        );
      }

      const draft = await response.json();

      if (!response.ok) {
        throw new Error(draft.error);
      }

      // Save opponent information and generated draft
      localStorage.setItem(
  "draft-assistant-opponent-data",
  JSON.stringify({
    ...opponentData,
    players,
    team_profile: enemyTeam,
    draft
  })
);

      // Navigate to draft result
      const params = new URLSearchParams({

        page: "draft",

        team: team.id,

        style,

        side

      });

      location.href = "index.html?" + params.toString();

    } catch (error) {

      $("opponent-error").textContent = error.message;

    } finally {

      button.disabled = false;

      $("cancel-opponents").disabled = false;
    }
  });
}