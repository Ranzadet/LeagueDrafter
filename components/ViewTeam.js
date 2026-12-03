import { $, make } from "./Storage.js";

const names = [
  "Blaze",
  "Echo",
  "Nova",
  "Rift",
  "Vex",
  "Drift",
  "Frost",
  "Shadow",
  "Pulse",
  "Storm",
  "Flame",
  "Onyx",
  "Ghost",
  "Wisp",
  "Talon"
];

const roles = ["Top", "Jungle", "Mid", "ADC", "Support"];

const ranks = [
  "Gold 2",
  "Platinum 4",
  "Platinum 1",
  "Emerald 3",
  "Emerald 1",
  "Diamond 4",
  "Diamond 3",
  "Diamond 2",
  "Diamond 1",
  "Master"
];

const champions = [
  "Ahri",
  "Yasuo",
  "Sett",
  "Jinx",
  "Lee Sin",
  "Thresh",
  "Viego",
  "Aurora",
  "Nunu",
  "Ekko",
  "Ashe",
  "Darius",
  "Kayn",
  "Morgana",
  "Akali",
  "Sivir",
  "Cho'Gath",
  "Gangplank",
  "Mordekaiser",
  "Braum",
  "Leona",
  "Orianna",
  "Xayah",
  "Rakan",
  "Aatrox",
  "Gwen",
  "Kha'Zix",
  "Lux",
  "Syndra",
  "Jhin"
];

function randomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(list) {
  return [...list].sort(() => Math.random() - 0.5);
}

function generateChampionPool() {
  return shuffle(champions).slice(0, 5).map(name => ({
    name,
    play: randomInt(50, 200),
    win_rate: randomInt(40, 60)
  }));
}

function generateMockPlayers() {
  const usedNames = new Set();

  return roles.map(role => {
    let name = randomItem(names);

    while (usedNames.has(name)) {
      name = randomItem(names);
    }

    usedNames.add(name);

    return {
      game_name: name,
      tagline: "NA1",
      solo_rank: randomItem(ranks),
      most_played_role: role,
      most_champions: generateChampionPool()
    };
  });
}

function renderPlayer(player) {
  const card = make("article", "", "team-member");

  const profile = make("div", "", "member-profile");

  profile.append(
    make("h3", `${player.game_name}#${player.tagline}`),
    make("p", player.solo_rank, "member-rank"),
    make("p", player.most_played_role)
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

  player.most_champions.forEach(champion => {
    const row = tbody.insertRow();

    const winRateText = champion.win_rate + "%";
    const winRateClass =
      champion.win_rate >= 50 ? "positive-wr" : "negative-wr";

    row.append(
      make("td", champion.name),
      make("td", String(champion.play)),
      make("td", winRateText, winRateClass)
    );
  });

  card.append(table);

  return card;
}

function renderMockTeam() {
  const players = generateMockPlayers();
  const results = $("team-results");

  results.replaceChildren();

  players.forEach(player => {
    results.append(renderPlayer(player));
  });

  $("team-status").textContent = "Example template only";
}

export default function renderViewTeam() {
  document.querySelector("main").outerHTML = `
    <main class="page view-team">
      <h1>View Team</h1>

      <form id="team-search-form">
        <input
          type="text"
          id="team-opgg-link"
          placeholder="Enter OP.GG multisearch link..."
        >

        <button
          id="search-team"
          class="primary"
          type="submit">
          Search Team
        </button>
      </form>

      <p id="team-status" class="muted"></p>

      <div id="team-results"></div>
    </main>
  `;

  $("team-search-form").addEventListener("submit", event => {
    event.preventDefault();
    renderMockTeam();
  });

  renderMockTeam();
}