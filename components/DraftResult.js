import { $, make, loadTeams } from "./Storage.js";

export default function renderDraftResult() {

  document.querySelector("main").outerHTML = `
    <main class="page view-team" id="draft-page">

      <h1>Draft Preview</h1>

      <p class="muted" id="draft-context">
        Empty draft layout
      </p>

      <p id="draft-message" class="error" role="alert"></p>

      <div id="draft-board" class="draft-board">

        <section class="draft-side blue" id="blue-side">

          <h2 id="blue-title">Blue Side</h2>

          <div id="blue-slots"></div>

        </section>

        <section class="draft-side red" id="red-side">

          <h2 id="red-title">Red Side</h2>

          <div id="red-slots"></div>

        </section>

      </div>

      <div class="actions draft-actions">

        <button id="edit-draft" class="primary" type="button">
          Edit Draft
        </button>

        <button id="cancel-edit" type="button" hidden>
          Cancel
        </button>

        <a class="button" href="index.html?page=generate">
          Generate Again
        </a>

      </div>

      <p class="muted center">
        This preview uses the latest generated draft.
        Edits are temporary.
      </p>

      <section>

        <h2>Opponent Information</h2>

        <p id="team-status"></p>

        <div id="team-results"></div>

      </section>

    </main>
  `;

  const teams = loadTeams();

  const params = new URLSearchParams(location.search);

  const team = teams.find(
    t => t.id === params.get("team")
  );

  const side = params.get("side") === "red"
    ? "red"
    : "blue";

  const teamName = team?.name || "Your Team";

  $("blue-title").textContent =
    "Blue Side — " + (
      side === "blue" ? teamName : "Opponent"
    );

  $("red-title").textContent =
    "Red Side — " + (
      side === "red" ? teamName : "Opponent"
    );

  $("draft-context").textContent =
    (params.get("style") || "Draft") +
    " · No generated draft loaded";

  const slots = {

    blue: {},

    red: {}

  };

  for (const s of ["blue", "red"]) {

    for (const type of ["ban", "pick"]) {

      for (let i = 1; i <= 5; i++) {

        slots[s][type + i] = "";

      }
    }
  }

  // Retrieve generated draft
  const saved = JSON.parse(
    localStorage.getItem("draft-assistant-opponent-data")
  );

  const draft = saved?.draft;

  if (draft?.slots) {

    Object.assign(
      slots.blue,
      draft.slots.blue
    );

    Object.assign(
      slots.red,
      draft.slots.red
    );

    $("draft-context").textContent =
      "Your style: " + draft.our_playstyle +
      " | Predicted enemy style: " + draft.opponent_playstyle;

    $("draft-message").textContent =
      (draft.warnings || []).join(" ");
  }

  let editing = false;


  function renderDraft() {

    for (const s of ["blue", "red"]) {

      const container = $(s + "-slots");

      container.replaceChildren();

      const prefix = s === "blue" ? "B" : "R";

      const groups = [

        ["Bans 1–3", "ban", [1, 2, 3]],

        ["Picks 1–3", "pick", [1, 2, 3]],

        ["Bans 4–5", "ban", [4, 5]],

        ["Picks 4–5", "pick", [4, 5]]

      ];

      for (const [heading, type, numbers] of groups) {

        container.append(
          make("h3", heading)
        );

        const group = make(

          "div",

          "",

          type === "ban"
            ? "ban-group" + (
                numbers.length === 2 ? " second" : ""
              )
            : "pick-group"

        );

        numbers.forEach(i => {

          const key = type + i;

          const slot = make(
            "div",
            "",
            type + "-slot"
          );

          const label = type === "ban"
            ? "Ban " + i
            : prefix + i;

          slot.append(
            make("span", label, "slot-label")
          );

          if (editing) {

            const input = make(
              "input",
              "",
              "slot-input"
            );

            input.value = slots[s][key];

            input.placeholder = "Champion";

            input.maxLength = 60;

            input.dataset.side = s;

            input.dataset.slot = key;

            input.setAttribute(
              "aria-label",
              s + " " + label
            );

            slot.append(input);

          } else {

            slot.append(
              make(
                "span",
                slots[s][key] || "—",
                "slot-value"
              )
            );
          }

          group.append(slot);
        });

        container.append(group);
      }
    }

    $("edit-draft").textContent =
      editing ? "Apply Changes" : "Edit Draft";

    $("cancel-edit").hidden = !editing;
  }


  $("edit-draft").addEventListener("click", () => {

    if (editing) {

      const inputs = [
        ...document.querySelectorAll(".slot-input")
      ];

      const names = inputs

        .map(i =>
          i.value.toLowerCase().replace(/[^a-z0-9]/g, "")
        )

        .filter(Boolean);

      if (new Set(names).size !== names.length) {

        $("draft-message").textContent =
          "A champion cannot occupy more than one pick or ban slot.";

        return;
      }

      inputs.forEach(input => {

        slots[input.dataset.side][input.dataset.slot] =
          input.value.trim();

      });
    }

    $("draft-message").textContent = "";

    editing = !editing;

    renderDraft();
  });


  $("cancel-edit").addEventListener("click", () => {

    editing = false;

    $("draft-message").textContent = "";

    renderDraft();
  });


  renderDraft();

  fetchOpponents();
}


function fetchOpponents() {

  const data = JSON.parse(
    localStorage.getItem("draft-assistant-opponent-data")
  );

  const results = $("team-results");

  if (!data) {

    $("team-status").textContent =
      "No opponent data available.";

    return;
  }

  results.replaceChildren();

  data.players.forEach(player => {

    results.append(
      renderPlayer(player)
    );

  });

  $("team-status").textContent =
    "Data provided by OP.GG";
}


function renderPlayer(player) {

  const card = make(
    "article",
    "",
    "team-member"
  );

  if (player.error) {

    card.append(

      make("h3", player.game_name),

      make("p", player.error, "error")

    );

    return card;
  }

  const profile = make(
    "div",
    "",
    "member-profile"
  );

  const username =
    player.game_name + "#" + player.tagline;

  let rank = "Unranked / Unavailable";

  if (player.solo_rank) {

    const tier = String(
      player.solo_rank.tier || "Unknown"
    );

    const division = player.solo_rank.division;

    if (
      ["MASTER", "GRANDMASTER", "CHALLENGER"]
        .includes(tier.toUpperCase())
    ) {

      rank = tier;

    } else {

      rank = tier + " " + (division ?? "");
    }
  }

  profile.append(

    make("h3", username),

    make("p", rank, "member-rank"),

    make(
      "p",
      "Role: " + (
        player.role ||
        player.most_played_role ||
        "Unknown"
      )
    )
  );

  if (player.role_percentage != null) {

    profile.append(
      make(
        "p",

        player.role_percentage + "% of " +
        player.role_sample_size + " recent ranked games",

        "muted"
      )
    );
  }

  profile.append(
    make(
      "p",
      "Season games: " + (player.season_games ?? "—"),
      "muted"
    )
  );

  card.append(profile);

  // Champion information
  const heading = make(
    "h3",
    "Top 5 Champions"
  );

  card.append(heading);

  const table = make(
    "table",
    "",
    "member-champions"
  );

  const header = table.createTHead().insertRow();

  header.append(

    make("th", "Champion"),

    make("th", "Games"),

    make("th", "WR")

  );

  const tbody = table.createTBody();

  (player.most_champions || []).forEach(champion => {

    const row = tbody.insertRow();

    const winRate = champion.win_rate == null
      ? "—"
      : champion.win_rate + "%";

    const winRateClass = champion.win_rate == null
      ? ""
      : champion.win_rate >= 50
        ? "positive-wr"
        : "negative-wr";

    row.append(

      make("td", champion.name),

      make("td", String(champion.play ?? "—")),

      make("td", winRate, winRateClass)

    );
  });

  card.append(table);

  if (!(player.most_champions || []).length) {

    card.append(
      make(
        "p",
        "No champion statistics available.",
        "muted"
      )
    );
  }

  card.append(
    make(
      "p",
      "Queue: " + (
        player.champion_game_type || "Unknown"
      ),
      "muted"
    )
  );

  return card;
}