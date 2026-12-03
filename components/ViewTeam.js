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
    const tier = player.solo_rank.tier;
    const division = player.solo_rank.division;

    if (["MASTER", "GRANDMASTER", "CHALLENGER"]
        .includes(tier.toUpperCase())) {
      rank = tier;
    } else {
      rank = tier + " " + (division ?? "");
    }
  }

  profile.append(
    make("h3", username),
    make("p", rank, "member-rank"),
    make("p", "Role: " + (player.most_played_role || "Unknown"))
  );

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

  champions.slice(0, 5).forEach(champion => {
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

  if (!champions.length) {
    card.append(
      make("p", "No champion statistics available.", "muted")
    );
  }

  return card;
}


export default function renderViewTeam() {
  document.querySelector("main").outerHTML = `
    <main class="page view-team">

      <h1>View Team</h1>

      <p id="team-status"></p>

      <div id="team-results"></div>

    </main>
  `;

  const data = JSON.parse(
    localStorage.getItem("draft-assistant-opponent-data")
  );

  const results = $("team-results");

  if (!data || !Array.isArray(data.players)) {
    $("team-status").textContent =
      "No opponent data available. Generate a draft first.";

    return;
  }

  data.players.forEach(player => {
    results.append(renderPlayer(player));
  });

  $("team-status").textContent =
    "Displaying last retrieved opponent team.";
}