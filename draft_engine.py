import asyncio
import csv
import math
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ROLES = ["Top", "Jungle", "Mid", "ADC", "Support"]
STYLES = ["Dive Composition", "Scaling", "Front-to-Back",
          "Pick/Skirmish", "Poke", "Split Push"]
ROW_NAMES = dict(zip(STYLES, ["Dive", "Scaling", "Ftb", "pick", "poke", "split push"]))


def champion_key(name):
    return "".join(c for c in str(name).casefold() if c.isalnum())


def load_scores():
    with open(BASE_DIR / "Champ_Scores.csv", encoding="utf-8-sig", newline="") as file:
        return {
            champion_key(row["Champion"]): {
                style: float("0" if row[style].strip() == "0-" else row[style])
                for style in STYLES
            }
            for row in csv.DictReader(file)
        }


def load_matchups():
    with open(BASE_DIR / "team_comp_matchups.csv", encoding="utf-8-sig", newline="") as file:
        rows = list(csv.reader(file))
    table = {row[0].strip(): dict(zip(rows[0][1:7], map(float, row[1:7])))
             for row in rows[1:]}
    return {style: table[ROW_NAMES[style]] for style in STYLES}


def win_rate_fraction(value):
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
    return value / 100 if is_percent or value > 1 else value


def extract_base_winrates(stats, champion_names):
    """Adapt overall OP.GG champion statistics, not player-specific win rates.
    Only use explicitly named overall/average win-rate fields; ignore matchups.
    """
    if hasattr(stats, "model_dump"):
        stats = stats.model_dump(mode="json")
    if isinstance(stats, dict):
        for field in ("data", "champions", "champion_stats", "stats", "results"):
            if isinstance(stats.get(field), (list, dict)):
                return extract_base_winrates(stats[field], champion_names)
        # Some responses index their rows by champion ID.
        stats = [dict(row, champion_id=key) for key, row in stats.items()
                 if str(key).isdigit() and isinstance(row, dict)]
    if not isinstance(stats, list):
        raise ValueError("Unrecognized OP.GG champion statistics format.")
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
        sources = [row.get("average_stats"), row.get("overall_stats"), row.get("stats"), row]
        for source in sources:
            if not isinstance(source, dict):
                continue
            rate = win_rate_fraction(source.get("win_rate", source.get("winrate")))
            if rate is not None:
                rates[champion_key(name)] = rate
                break
    if not rates:
        raise ValueError("No overall win rates found in OP.GG statistics. Inspect champion_stats.json and update extract_base_winrates().")
    return rates


async def fetch_base_winrates():
    from opgg.opgg import OPGG

    async with OPGG() as opgg:
        print("Retrieving champion statistics...")

        stats = await opgg.get_champion_stats_async()

        if not stats:
            raise ValueError("OP.GG returned no champion statistics.")

        print("Retrieving champion names...")

        champions = await opgg.get_all_champions_async()

        if not champions:
            raise ValueError("OP.GG returned no champion names.")

        names = {
            str(c.id): c.name
            for c in champions
        }

        print("Extracting base win rates...")

        rates = extract_base_winrates(stats, names)

        print("Champion win rates retrieved:", len(rates))

        return rates

def get_base_winrates():
    return asyncio.run(asyncio.wait_for(fetch_base_winrates(), timeout=45))


def ordered_players(team):
    players = team.get("players", [])
    if len(players) != 5 or {p.get("role") for p in players} != set(ROLES):
        raise ValueError("Both teams must have exactly one player in each role.")
    return sorted(players, key=lambda player: ROLES.index(player["role"]))


def build_pools(team, scores, rates, enemy=False):
    pools = []
    missing = set()
    for player in ordered_players(team):
        champions = player.get("champions", [])
        most_played = max(champions, key=lambda c: float(c.get("play") or 0), default=None)
        pool = []
        for champion in champions:
            name = champion["name"]
            key = champion_key(name)
            if key not in scores or key not in rates:
                missing.add(name)
                continue
            if enemy:
                comfort = 10 if champion is most_played else min(10, max(0, float(champion.get("play") or 0) / 2))
            else:
                comfort = float(champion["comfort"])
                if not 0 <= comfort <= 10:
                    raise ValueError(f"Invalid comfortability for {name}.")
            pool.append({"name": name, "key": key, "comfort": comfort,
                         "base_winrate": rates[key], "styles": scores[key]})
        pools.append(pool)
    return pools, missing


def pick_score(champion, style=None):
    fit = champion["styles"][style] / 500 if style else 0
    return champion["comfort"] / 40 + champion["base_winrate"] + fit


def counter_score(champion, chooser_style, matchups):
    return -sum(champion["styles"][style] * matchups[chooser_style][style]
                for style in STYLES) / 20


def ban_score(champion, chooser_style, matchups):
    return pick_score(champion) + counter_score(champion, chooser_style, matchups)


def choose(pools, score, used):
    result = []
    for pool in pools:
        candidates = [c for c in pool if c["key"] not in used]
        best = max(candidates, key=score, default=None)
        result.append(best)
        if best:
            used.add(best["key"])
    return result


def strongest_style(picks):
    if not any(picks):
        raise ValueError("Cannot infer a team composition without any available picks.")
    totals = {style: sum(c["styles"][style] for c in picks if c) for style in STYLES}
    return max(totals, key=totals.get), totals


def generate_draft(our_team, enemy_team, style, side, base_winrates):
    scores = load_scores()
    matchups = load_matchups()
    style = style.replace("Pick / Skirmish", "Pick/Skirmish")
    if style not in STYLES and style != "Comfort Picks":
        raise ValueError("Invalid drafting style.")
    if side not in ("blue", "red"):
        raise ValueError("Invalid draft side.")
    our_pools, our_missing = build_pools(our_team, scores, base_winrates)
    enemy_pools, enemy_missing = build_pools(enemy_team, scores, base_winrates, enemy=True)
    fit_style = None if style == "Comfort Picks" else style

    # Preliminary picks determine the opponent's preferred composition.
    enemy_preliminary = choose(enemy_pools, pick_score, set())
    enemy_style, enemy_totals = strongest_style(enemy_preliminary)
    our_style = style
    if not fit_style:
        our_preliminary = choose(our_pools, pick_score, set())
        our_style, _ = strongest_style(our_preliminary)

    # Each team's bans target the other team's champion pools.
    used = set()
    other_side = "red" if side == "blue" else "blue"
    bans = {}
    pick_pools = {side: our_pools, other_side: enemy_pools}
    ban_pools = {side: enemy_pools, other_side: our_pools}
    styles = {side: our_style, other_side: enemy_style}
    for s in ("blue", "red"):
        bans[s] = choose(ban_pools[s], lambda c: ban_score(c, styles[s], matchups), used)

    # Recalculate picks after bans, enforcing globally unique champion names.
    # This is a score-based preview, not the actual tournament pick order.
    picks = {}
    for s in ("blue", "red"):
        picks[s] = choose(pick_pools[s], lambda c: pick_score(c, fit_style if s == side else None), used)

    slots = {s: {} for s in ("blue", "red")}
    for s in slots:
        for kind, selections in (("ban", bans[s]), ("pick", picks[s])):
            for i, champion in enumerate(selections, 1):
                slots[s][f"{kind}{i}"] = champion["name"] if champion else ""
    warnings = []
    missing = sorted(our_missing | enemy_missing)
    if missing:
        warnings.append("Missing champion scores or OP.GG base win rates: " + ", ".join(missing))
    if any(not value for team in slots.values() for value in team.values()):
        warnings.append("Some slots are empty because no eligible unused champion remained in that player's pool.")
    return {"slots": slots, "our_playstyle": our_style,
            "opponent_playstyle": enemy_style, "opponent_style_totals": enemy_totals,
            "warnings": warnings}
