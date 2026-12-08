import asyncio
from collections import Counter
from urllib.parse import urlsplit, parse_qs

from opgg.opgg import OPGG
from opgg.params import Region, Queue, SearchReturnType, GameType


def parse_opgg_link(link, require_five=True):

    url = urlsplit(link.strip())

    if url.scheme != "https" or url.hostname not in (
        "op.gg", "www.op.gg"
    ):
        raise ValueError("Invalid OP.GG link.")

    parts = url.path.strip("/").split("/")

    if parts[0] == "lol":
        parts = parts[1:]

    if len(parts) != 2 or parts[0] != "multisearch":
        raise ValueError("Enter an OP.GG multisearch link.")

    region = parts[1].upper()

    if region not in Region.__members__ or region == "ANY":
        raise ValueError("Unsupported region.")

    query = parse_qs(url.query)

    summoners = query.get("summoners", [""])[0]

    players = [
        name.strip()
        for name in summoners.split(",")
        if name.strip()
    ]

    if not 1 <= len(players) <= 5:
        raise ValueError("Enter between 1 and 5 players.")

    if require_five and len(players) != 5:
        raise ValueError(
            "Draft generation requires exactly 5 players."
        )

    if len(set(p.casefold() for p in players)) != len(players):
        raise ValueError("Duplicate players.")

    for player in players:

        name, separator, tag = player.partition("#")

        if not separator or not name.strip() or not tag.strip():
            raise ValueError("Enter full Riot IDs.")

    return Region[region], players


def normalize_queue(value):

    value = getattr(value, "value", value)

    value = "".join(
        c for c in str(value or "").upper()
        if c.isalnum()
    )

    if value in (
        "SOLO",
        "SOLORANKED",
        "RANKEDSOLO",
        "RANKEDSOLO5X5",
        "SOLODUO"
    ):
        return "SOLO"

    if value in (
        "FLEX",
        "FLEXRANKED",
        "RANKEDFLEX",
        "RANKEDFLEX5X5"
    ):
        return "FLEX"

    return value


# Retrieve total seasonal games from league_stats
def season_total(summoner, champion_game_type):

    queue = normalize_queue(champion_game_type)

    if not queue:
        return None

    queues = (
        {"SOLO", "FLEX"}
        if queue == "RANKED"
        else {queue}
    )

    total = 0
    found = False

    for league in summoner.league_stats or []:

        if normalize_queue(league.game_type) not in queues:
            continue

        wins = getattr(league, "win", None)
        losses = getattr(league, "lose", None)

        if wins is None:
            wins = getattr(league, "wins", None)

        if losses is None:
            losses = getattr(league, "losses", None)

        if (
            isinstance(wins, int)
            and isinstance(losses, int)
            and wins >= 0
            and losses >= 0
        ):
            total += wins + losses
            found = True

    return total if found else None


def select_opponent_champions(opponents):

    used = set()

    for player in opponents:

        player["selected_champion"] = None

        for champion in player.get("most_champions", []):

            if champion["id"] not in used:

                player["selected_champion"] = champion["name"]

                used.add(champion["id"])

                break

    return opponents


async def get_most_played_role(opgg, match):

    games = await opgg.get_recent_games_async(
        search_result=match,
        results=20,
        game_type=GameType.RANKED
    )

    role_names = {
        "TOP": "Top",
        "JUNGLE": "Jungle",
        "MID": "Mid",
        "MIDDLE": "Mid",
        "ADC": "ADC",
        "BOT": "ADC",
        "BOTTOM": "ADC",
        "SUPPORT": "Support",
        "UTILITY": "Support"
    }

    positions = Counter()

    for game in games:

        if game.is_remake or not game.my_data:
            continue

        position = game.my_data.position

        if position:

            role = role_names.get(position.upper())

            if role:
                positions[role] += 1

    total = sum(positions.values())

    if not total:

        return {
            "most_played_role": "Unknown",
            "role_percentage": None,
            "role_sample_size": 0
        }

    role, count = positions.most_common(1)[0]

    return {
        "most_played_role": role,
        "role_percentage": round(count / total * 100),
        "role_sample_size": total
    }


async def fetch_opponents(link, view_team=False):

    region, players = parse_opgg_link(
        link,
        require_five=not view_team
    )

    opponents = []

    async with OPGG() as opgg:

        champions = await opgg.get_all_champions_async()

        champion_names = {
            champion.id: champion.name
            for champion in champions
        }

        for player in players:

            results = await opgg.search_async(
                player,
                region,
                SearchReturnType.SIMPLE
            )

            match = next(
                (
                    result for result in (results or [])
                    if (
                        f"{result.summoner.game_name}"
                        f"#{result.summoner.tagline}"
                    ).casefold() == player.casefold()
                ),
                None
            )

            if match is None:

                opponents.append({
                    "game_name": player,
                    "error": "Player not found."
                })

                continue

            summoner = await opgg.get_summoner_async(match)

            # Retrieve Solo/Duo rank using league_stats
            solo_rank = None

            for league in summoner.league_stats or []:

                if (
                    normalize_queue(league.game_type) == "SOLO"
                    and league.tier_info
                    and league.tier_info.tier
                ):

                    solo_rank = {
                        "tier": league.tier_info.tier,
                        "division": league.tier_info.division
                    }

                    break

            # Retrieve champion statistics using most_champions
            most_champions = []
            champion_game_type = None

            if summoner.most_champions:

                champion_game_type = (
                    summoner.most_champions.game_type
                )

                stats = (
                    summoner.most_champions.champion_stats or []
                )

                stats = sorted(
                    stats,
                    key=lambda champion: champion.play or 0,
                    reverse=True
                )

                for champion in stats[:5]:

                    games = champion.play
                    wins = champion.win

                    win_rate = (
                        round(wins / games * 100, 1)
                        if games and wins is not None
                        else None
                    )

                    most_champions.append({
                        "id": champion.id,

                        "name": champion_names.get(champion.id)
                                or f"Champion {champion.id}",

                        "play": games,

                        "win_rate": win_rate
                    })

            # Keep the season total on the same queue as champion stats.
            total_games = season_total(
                summoner,
                champion_game_type
            )

            # Retrieve most-played champion
            most_played_champion = (
                most_champions[0]["name"]
                if most_champions
                else None
            )

            # Print retrieved statistics to the terminal
            print("\nPlayer:", summoner.game_name)
            print("Queue:", champion_game_type)
            print("Total seasonal games:", total_games)
            print("Most played champion:", most_played_champion)

            # Debugging if seasonal games cannot be retrieved
            if total_games is None:

                print("League statistics:")
                print(summoner.league_stats)

                print("Most played champion statistics:")
                print(summoner.most_champions)

            # Create opponent profile
            player_data = {
                "game_name": summoner.game_name,

                "tagline": summoner.tagline,

                "solo_rank": solo_rank,

                "most_champions": most_champions,

                "most_played_champion": most_played_champion,

                "champion_game_type": getattr(
                    champion_game_type,
                    "value",
                    champion_game_type
                ),

                "season_games": total_games
            }

            if view_team:

                try:

                    role_data = await asyncio.wait_for(
                        get_most_played_role(opgg, match),
                        timeout=10
                    )

                    player_data.update(role_data)

                except Exception:

                    player_data.update({
                        "most_played_role": "Unavailable",
                        "role_percentage": None,
                        "role_sample_size": 0
                    })

            opponents.append(player_data)

    if view_team:
        return opponents

    return select_opponent_champions(opponents)


def get_opponents(link):

    return asyncio.run(
        asyncio.wait_for(
            fetch_opponents(link),
            timeout=60
        )
    )


def get_team_profiles(link):

    return asyncio.run(
        asyncio.wait_for(
            fetch_opponents(link, view_team=True),
            timeout=120
        )
    )