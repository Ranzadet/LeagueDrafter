import { $, make, loadTeams } from "./Storage.js";

export default function renderDraftResult() {
  document.querySelector("main").outerHTML = `
    <main class="page" id="draft-page">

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
        This preview is temporary. No draft is saved.
      </p>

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
    "Blue Side — " + (side === "blue" ? teamName : "Opponent");

  $("red-title").textContent =
    "Red Side — " + (side === "red" ? teamName : "Opponent");

  $("draft-context").textContent =
    (params.get("style") || "Draft") + " · Frontend preview only";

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
        container.append(make("h3", heading));

        const group = make(
          "div",
          "",
          type === "ban"
            ? "ban-group" + (numbers.length === 2 ? " second" : "")
            : "pick-group"
        );

        numbers.forEach(i => {
          const key = type + i;

          const slot = make("div", "", type + "-slot");

          const label = type === "ban"
            ? "Ban " + i
            : prefix + i;

          slot.append(
            make("span", label, "slot-label")
          );

          if (editing) {
            const input = make("input", "", "slot-input");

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
        .map(i => i.value.trim().toLowerCase())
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
}



async function fetchOpponents() {
  const link = params.get("opponent");

  if (!link) {
    $("opponent-status").textContent =
      "No opponent link provided.";
    return;
  }

  $("opponent-status").textContent =
    "Retrieving opponent information...";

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
      throw new Error(data.error);
    }

    $("opponent-status").textContent =
      "Data provided by OP.GG";

    const container = $("opponent-players");

    container.replaceChildren();

    data.players.forEach(player => {
      const card = make("article", "", "player-card");
      const details = make("div");

      if (player.error) {
        card.append(
          make("h3", player.game_name),
          make("p", player.error)
        );

        container.append(card);
        return;
      }

      let rank = "Unranked / Unavailable";

      if (player.solo_rank) {
        const tier = player.solo_rank.tier;
        const division = player.solo_rank.division;

        if (["MASTER", "GRANDMASTER", "CHALLENGER"]
            .includes(tier.toUpperCase())) {
          rank = tier;
        } else {
          rank = tier + " " + (division ?? "");
        }
      }

      details.append(
        make("h3", player.game_name + "#" + player.tagline),
        make("p", "Solo Rank: " + rank)
      );

      const table = make("table");
      const header = table.createTHead().insertRow();

      header.append(
        make("th", "Champion"),
        make("th", "Games Played")
      );

      const tbody = table.createTBody();

      player.most_champions.forEach(champion => {
        const row = tbody.insertRow();

        row.append(
          make("td", champion.name),
          make("td", String(champion.play ?? "—"))
        );
      });

      details.append(
        make(
          "p",
          "Champion queue: " +
          (player.champion_game_type || "Unknown"),
          "muted"
        )
      );

      if (!player.most_champions.length) {
        details.append(
          make("p", "No champion statistics available.")
        );
      }

      card.append(details, table);
      container.append(card);
    });

    console.log(data.players);

  } catch (error) {
    $("opponent-status").textContent = error.message;
  }
}