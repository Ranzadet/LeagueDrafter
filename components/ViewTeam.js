import { $, make } from "./Storage.js";

export function renderPlayer(player) {
  const card = make("article", "", "team-member");

  if (player.error) {
    card.append(
      make("h3", player.game_name),
      make("p", player.error, "error")
    );

    return card;
  }

  const profile = make("div", "", "member-profile");

  const username = player.game_name + "#" + player.tagline;

  let rank = "Unranked / Unavailable";

  if (player.solo_rank) {
    const tier = String(player.solo_rank.tier).toUpperCase();
    const division = player.solo_rank.division;

    if (tier === "UNRANKED") {
      rank = "Unranked";

    } else if (
      ["MASTER", "GRANDMASTER", "CHALLENGER"].includes(tier)
    ) {
      rank = tier;

    } else {
      rank = tier + " " + (division ?? "");
    }
  }

  profile.append(
    make("h3", username),
    make("p", rank, "member-rank")
  );

  if (player.most_played_role) {
    profile.append(
      make("p", "Role: " + player.most_played_role)
    );
  }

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

  if (player.selected_champion) {
    profile.append(
      make("p", "Predicted Pick: " + player.selected_champion)
    );
  }

  card.append(profile);
  card.append(make("h3", "Top 5 Champions"));

  const table = make("table", "", "member-champions");

  const header = table.createTHead().insertRow();

  header.append(
    make("th", "Champion"),
    make("th", "Games"),
    make("th", "WR")
  );

  const tbody = table.createTBody();
  const champions = player.most_champions || [];

  champions.forEach(champion => {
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

    if (champion.name === player.selected_champion) {
      row.style.backgroundColor = "#b71c1c";
    }
  });

  card.append(table);

  if (!champions.length) {
    card.append(
      make("p", "No champion statistics available.", "muted")
    );
  }

  card.append(
    make(
      "p",
      "Queue: " + (player.champion_game_type || "Unknown"),
      "muted"
    )
  );

  return card;
}


export default function renderViewTeam() {
  document.querySelector("main").outerHTML = `
    <main class="page view-team">

      <h1>View Team</h1>

      <form id="team-search-form">

        <input
          type="url"
          id="team-opgg-link"
          placeholder="Enter OP.GG multisearch link"
          required>

        <button
          id="search-team"
          class="primary"
          type="submit">
          Search Team
        </button>

      </form>

      <p id="team-status"></p>

      <div id="team-results"></div>

    </main>
  `;

  $("team-search-form").addEventListener("submit", async event => {
    event.preventDefault();

    const link = $("team-opgg-link").value.trim();

    const status = $("team-status");
    const results = $("team-results");
    const searchButton = $("search-team");

    status.textContent = "Retrieving team information...";

    searchButton.disabled = true;
    results.replaceChildren();

    try {
      const response = await fetch("/api/team", {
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

      data.players.forEach(player => {
        results.append(renderPlayer(player));
      });

      const count = data.players.filter(p => !p.error).length;

      status.textContent =
        `Retrieved ${count}/${data.players.length} players — OP.GG`;

    } catch (error) {
      status.textContent = error.message;

    } finally {
      searchButton.disabled = false;
    }
  });
}