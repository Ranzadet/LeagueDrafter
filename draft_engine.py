import asyncio
import csv
import json
import math
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

ROLES = ["Top", "Jungle", "Mid", "ADC", "Support"]

STYLES = [
    "Dive Composition",
    "Scaling",
    "Front-to-Back",
    "Pick/Skirmish",
    "Poke",
    "Split Push"
]

ROW_NAMES = dict(zip(STYLES, [
    "Dive",
    "Scaling",
    "Ftb",
    "pick",
    "poke",
    "split push"
]))


def champion_key(name):
    return "".join(
        c for c in str(name).casefold()
        if c.isalnum()
    )


def load_scores():

    path = BASE_DIR / "LeagueDrafter_Champion_Scores.csv"

    if not path.exists():
        path = BASE_DIR / "Champ_Scores.csv"

    with open(path, encoding="utf-8-sig", newline="") as file:

        return {
            champion_key(row["Champion"]): {
                style: float(
                    "0" if row[style].strip() == "0-"
                    else row[style]
                )
                for style in STYLES
            }
            for row in csv.DictReader(file)
        }


def load_matchups():

    with open(
        BASE_DIR / "team_comp_matchups.csv",
        encoding="utf-8-sig",
        newline=""
    ) as file:

        rows = list(csv.reader(file))

    table = {
        row[0].strip(): dict(
            zip(rows[0][1:7], map(float, row[1:7]))
        )
        for row in rows[1:]
    }

    return {
        style: table[ROW_NAMES[style]]
        for style in STYLES
    }


# Load champion role restrictions
def load_champion_roles():

    with open(
        BASE_DIR / "champion_roles.json",
        encoding="utf-8-sig"
    ) as file:

        data = json.load(file)

    return {
        role: {
            champion_key(name)
            for name in data[
                "sup" if role == "Support" else role
            ]
        }
        for role in ROLES
    }


def win_rate_fraction(value, is_percentage=False):

    if value is None or isinstance(value, bool):
        return None

    try:
        text = str(value).strip()
        is_percent = text.endswith("%")
        value = float(text.rstrip("%"))

    except (TypeError, ValueError):
        return None

    if not math.isfinite(value) or not 0 <= value <= 100:
        return None

    return (
        value / 100
        if is_percentage or is_percent or value > 1
        else value
    )


def combined_winrate(games_played, player_winrate, base_winrate):

    if player_winrate is None:
        player_winrate = base_winrate

    return (
        games_played * player_winrate
        + 100 * base_winrate
    ) / (100 + games_played)


def extract_base_winrates(stats, champion_names):

    if hasattr(stats, "model_dump"):
        stats = stats.model_dump(mode="json")

    if isinstance(stats, dict):

        for field in (
            "data",
            "champions",
            "champion_stats",
            "stats",
            "results"
        ):

            if isinstance(stats.get(field), (list, dict)):

                return extract_base_winrates(
                    stats[field],
                    champion_names
                )

        stats = [
            dict(row, champion_id=key)
            for key, row in stats.items()
            if str(key).isdigit() and isinstance(row, dict)
        ]

    if not isinstance(stats, list):

        raise ValueError(
            "Unrecognized OP.GG champion statistics format."
        )

    rates = {}

    for row in stats:

        if hasattr(row, "model_dump"):
            row = row.model_dump(mode="json")

        if not isinstance(row, dict):
            continue

        summary = row.get("summary")

        if isinstance(summary, dict):
            row = {**row, **summary}

        cid = row.get("champion_id", row.get("id"))

        name = champion_names.get(str(cid))

        if not name:
            continue

        sources = [
            row.get("average_stats"),
            row.get("overall_stats"),
            row.get("stats"),
            row
        ]

        for source in sources:

            if not isinstance(source, dict):
                continue

            rate = win_rate_fraction(
                source.get("win_rate", source.get("winrate"))
            )

            if rate is not None:

                rates[champion_key(name)] = rate

                break

    if not rates:

        raise ValueError(
            "No overall win rates found in OP.GG statistics. "
            "Inspect champion_stats.json and update "
            "extract_base_winrates()."
        )

    return rates


async def fetch_base_winrates():

    from opgg.opgg import OPGG

    async with OPGG() as opgg:

        stats = await opgg.get_champion_stats_async()

        if not stats:

            raise ValueError(
                "OP.GG returned no champion statistics."
            )

        champions = await opgg.get_all_champions_async()

        if not champions:

            raise ValueError(
                "OP.GG returned no champion names."
            )

    names = {
        str(c.id): c.name
        for c in champions
    }

    return extract_base_winrates(stats, names)


def get_base_winrates():

    return asyncio.run(
        asyncio.wait_for(
            fetch_base_winrates(),
            timeout=45
        )
    )


def ordered_players(team):

    players = team.get("players", [])

    if (
        len(players) != 5 or
        {p.get("role") for p in players} != set(ROLES)
    ):

        raise ValueError(
            "Both teams must have exactly one player in each role."
        )

    return sorted(
        players,
        key=lambda player: ROLES.index(player["role"])
    )


def game_count(value, label):

    if value is None or isinstance(value, bool) or value == "":

        raise ValueError(f"Missing {label}.")

    try:

        number = float(value)

    except (ValueError, TypeError):

        raise ValueError(f"Invalid {label}.") from None

    if (
        not math.isfinite(number) or
        number < 0 or
        not number.is_integer()
    ):

        raise ValueError(
            f"{label} must be a nonnegative whole number."
        )

    return int(number)


# Construct champion pools for each player
def build_pools(team, scores, rates, enemy=False):

    pools = []

    missing = set()

    for player in ordered_players(team):

        player_name = player.get("name", player["role"])

        champions = player.get("champions") or []

        if not champions:

            raise ValueError(
                f"No champion pool for {player_name}."
            )

        total = game_count(
            player.get("season_games"),
            f"season games for {player_name}"
        )

        counts = [
            game_count(
                c.get("play"),
                f"games on {c['name']} for {player_name}"
            )
            for c in champions
        ]

        if sum(counts) > total:

            raise ValueError(
                f"Champion games exceed total season games "
                f"for {player_name}."
            )

        most_name = player.get("most_played_champion")

        if enemy and total > 0 and not most_name and max(counts) > 0:

            most_name = champions[
                counts.index(max(counts))
            ]["name"]

        if not enemy and total > 0 and not most_name:

            raise ValueError(
                f"Enter the season's most-played champion "
                f"for {player_name}."
            )

        most_key = champion_key(most_name) if most_name else None

        pool = []

        for champion, games in zip(champions, counts):

            name = champion["name"]

            key = champion_key(name)

            if key not in scores or key not in rates:

                missing.add(name)

                continue

            # Estimated comfortability
            estimated = (
                10
                if total > 0 and games > 0 and key == most_key
                else min(games / 2, 10)
            )

            # Champion play frequency
            frequency = games / total * 0.1 if total else 0.0

            player_winrate_value = champion.get("win_rate")
            player_winrate = win_rate_fraction(
                player_winrate_value,
                is_percentage=True
            )

            if (
                player_winrate_value is not None and
                player_winrate is None
            ):
                raise ValueError(
                    f"Invalid win rate for {name} and {player_name}."
                )

            adjusted_winrate = combined_winrate(
                games,
                player_winrate,
                rates[key]
            )

            if enemy:

                comfort = estimated

            else:

                try:

                    comfort = float(champion["comfort"])

                except (KeyError, TypeError, ValueError):

                    raise ValueError(
                        f"Invalid comfortability for "
                        f"{player_name}: {name}."
                    ) from None

                if not 1 <= comfort <= 10:

                    raise ValueError(
                        f"Invalid comfortability for "
                        f"{player_name}: {name}."
                    )

            pool.append({

                "name": name,

                "key": key,

                "comfort": comfort,

                "estimated_comfort": estimated,

                "frequency": frequency,

                "combined_winrate": adjusted_winrate,

                "styles": scores[key]

            })

        pools.append(pool)

    return pools, missing


# Restrict champion picks based on assigned player roles
def filter_pick_pools(pools, champion_roles):

    filtered = []

    for role, pool in zip(ROLES, pools):

        allowed = champion_roles[role]

        valid_champions = [
            champion
            for champion in pool
            if champion["key"] in allowed
        ]

        filtered.append(valid_champions)

    return filtered


# Our pick calculation and opponent pick calculation
def pick_score(champion, style=None, enemy=False):

    fit = champion["styles"][style] / 500 if style else 0

    frequency = champion["frequency"] if enemy else 0

    return (
        champion["comfort"] / 40
        + champion["combined_winrate"]
        + fit
        + frequency
    )


# Playstyle counter score
def counter_score(champion, chooser_style, matchups):

    return -sum(
        champion["styles"][style]
        * matchups[chooser_style][style]
        for style in STYLES
    ) / 20


# Our ban calculation and opponent ban calculation
def ban_score(champion, chooser_style, matchups):

    return (
        champion["estimated_comfort"] / 40
        + champion["frequency"]
        + champion["combined_winrate"]
        + counter_score(champion, chooser_style, matchups)
    )


# Select the highest-scoring available champion
def choose(pools, score, used):

    result = []

    for pool in pools:

        candidates = [
            c for c in pool
            if c["key"] not in used
        ]

        best = max(
            candidates,
            key=score,
            default=None
        )

        result.append(best)

        if best:

            used.add(best["key"])

    return result


# Determine the team's strongest composition
def strongest_style(picks):

    if not any(picks):

        raise ValueError(
            "Cannot infer a team composition "
            "without any available picks."
        )

    totals = {
        style: sum(
            c["styles"][style]
            for c in picks if c
        )
        for style in STYLES
    }

    return max(totals, key=totals.get), totals


# Generate the complete draft
def generate_draft(
    our_team,
    enemy_team,
    style,
    side,
    base_winrates
):

    scores = load_scores()

    matchups = load_matchups()

    champion_roles = load_champion_roles()

    style = style.replace(
        "Pick / Skirmish",
        "Pick/Skirmish"
    )

    if style not in STYLES and style != "Comfort Picks":

        raise ValueError("Invalid drafting style.")

    if side not in ("blue", "red"):

        raise ValueError("Invalid draft side.")

    # Construct our team's champion pools
    our_pools, our_missing = build_pools(
        our_team,
        scores,
        base_winrates
    )

    # Construct opponent's champion pools
    enemy_pools, enemy_missing = build_pools(
        enemy_team,
        scores,
        base_winrates,
        enemy=True
    )

    # Filter our champion pools based on player roles
    our_pick_pools = filter_pick_pools(
        our_pools,
        champion_roles
    )

    # Filter opponent champion pools based on player roles
    enemy_pick_pools = filter_pick_pools(
        enemy_pools,
        champion_roles
    )

    fit_style = None if style == "Comfort Picks" else style

    # Preliminary opponent picks
    enemy_preliminary = choose(
        enemy_pick_pools,
        lambda c: pick_score(c, enemy=True),
        set()
    )

    # Predict enemy composition
    enemy_style, enemy_totals = strongest_style(
        enemy_preliminary
    )

    our_style = style

    if not fit_style:

        our_preliminary = choose(
            our_pick_pools,
            pick_score,
            set()
        )

        our_style, _ = strongest_style(
            our_preliminary
        )

    # Shared set to prevent duplicate picks and bans
    used = set()

    other_side = "red" if side == "blue" else "blue"

    bans = {}

    # Role-restricted champion pools for picks
    pick_pools = {
        side: our_pick_pools,
        other_side: enemy_pick_pools
    }

    # Original champion pools for bans
    ban_pools = {
        side: enemy_pools,
        other_side: our_pools
    }

    styles = {
        side: our_style,
        other_side: enemy_style
    }

    # Calculate bans
    for s in ("blue", "red"):

        bans[s] = choose(
            ban_pools[s],
            lambda c: ban_score(
                c,
                styles[s],
                matchups
            ),
            used
        )

    # Calculate final picks
    picks = {}

    for s in ("blue", "red"):

        picks[s] = choose(
            pick_pools[s],
            lambda c: pick_score(
                c,
                fit_style if s == side else None,
                enemy=s != side
            ),
            used
        )

    # Create draft board slots
    slots = {
        "blue": {},
        "red": {}
    }

    for s in slots:

        for kind, selections in (
            ("ban", bans[s]),
            ("pick", picks[s])
        ):

            for i, champion in enumerate(selections, 1):

                slots[s][f"{kind}{i}"] = (
                    champion["name"]
                    if champion
                    else ""
                )

    warnings = []

    # Check whether each player has role-eligible champions
    for team_name, pools in (
        ("Your team", our_pick_pools),
        ("Opponent", enemy_pick_pools)
    ):

        for role, pool in zip(ROLES, pools):

            if not pool:

                warnings.append(
                    f"{team_name}: No eligible champions "
                    f"with scoring data for {role}."
                )

    # Check missing champion scores or base win rates
    missing = sorted(our_missing | enemy_missing)

    if missing:

        warnings.append(
            "Missing champion scores or OP.GG base win rates: "
            + ", ".join(missing)
        )

    # Check empty draft slots
    if any(
        not value
        for team in slots.values()
        for value in team.values()
    ):

        warnings.append(
            "Some slots are empty because no eligible "
            "unused champion remained in that player's pool."
        )

    return {

        "slots": slots,

        "our_playstyle": our_style,

        "opponent_playstyle": enemy_style,

        "opponent_style_totals": enemy_totals,

        "warnings": warnings,

        "scoring_version": "player-winrate-weighted-v4"

    }