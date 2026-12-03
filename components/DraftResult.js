import { $, make, loadTeams } from "./Storage.js";
import { renderPlayer } from "./ViewTeam.js";

export default function renderDraftResult() {
  document.querySelector("main").outerHTML = `
    <main class="page" id="draft-page">

      <h1>Draft Preview</h1>

      <p class="muted" id="draft-context"></p>

      <p id="opponent-status"></p>

      <p id="draft-message" class="error"></p>

      <div id="draft-board" class="draft-board">

        <section class="draft-side blue">
          <h2 id="blue-title">Blue Side</h2>
          <div id="blue-slots"></div>
        </section>

        <section class="draft-side red">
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

      <section id="opponent-info">

        <h2>Opponent Analysis</h2>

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
    "Blue Side — " + (side === "blue" ? teamName : "Opponent");

  $("red-title").textContent =
    "Red Side — " + (side === "red" ? teamName : "Opponent");

  $("draft-context").textContent =
    (params.get("style") || "Draft") +
    " · Opponent picks based on champion frequency";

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
        .map(input => input.value.trim().toLowerCase())
        .filter(Boolean);

      if (new Set(names).size !== names.length) {
        $("draft-message").textContent =
          "A champion cannot be picked or banned twice.";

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


  async function fetchOpponents() {
    const link = params.get("opponent");

    if (!link) {
      $("opponent-status").textContent =
        "No opponent link provided.";

      return;
    }

    $("opponent-status").textContent =
      "Retrieving opponent information...";

    $("edit-draft").disabled = true;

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

      const opponents = data.players;

      const opponentSide =
        side === "blue" ? "red" : "blue";

      opponents.slice(0, 5).forEach((player, index) => {
        slots[opponentSide]["pick" + (index + 1)] =
          player.selected_champion || "";
      });

      renderDraft();

      const results = $("team-results");

      results.replaceChildren();

      opponents.forEach(player => {
        results.append(renderPlayer(player));
      });

      const count = opponents.filter(
        player => player.selected_champion
      ).length;

      $("opponent-status").textContent =
        `Generated ${count}/5 opponent picks — OP.GG`;

    } catch (error) {
      $("opponent-status").textContent = error.message;

    } finally {
      $("edit-draft").disabled = false;
    }
  }

  renderDraft();
  fetchOpponents();
}