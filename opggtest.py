import asyncio
import logging
from collections import Counter
from urllib.parse import urlsplit, parse_qs

from opgg.opgg import OPGG
from opgg.params import Region, Queue, SearchReturnType, GameType

logger = logging.getLogger(__name__)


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
        raise ValueError("Draft generation requires exactly 5 players.")

    if len(set(p.casefold() for p in players)) != len(players):
        raise ValueError("Duplicate players.")

    for player in players:
        name, separator, tag = player.partition("#")

        if not separator or not name.strip() or not tag.strip():
            raise ValueError("Enter full Riot IDs.")

    return Region[region], players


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
            position = getattr(position, "value", position)
            role = role_names.get(str(position).upper())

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


async def find_player(opgg, player, region):
    results = await opgg.search_async(
        player,
        region,
        SearchReturnType.SIMPLE
    )

    def exact_match(results):
        return next(
            (
                result for result in results
                if (
                    f"{result.summoner.game_name}"
                    f"#{result.summoner.tagline}"
                ).casefold() == player.casefold()
            ),
            None
        )

    match = exact_match(results)

    if match is None:
        name = player.split("#", 1)[0]

        results = await opgg.search_async(
            name,
            region,
            SearchReturnType.SIMPLE
        )

        match = exact_match(results)

    return match


async def get_player_profile(
    opgg, player, region, champion_names, view_team
):
    match = await find_player(opgg, player, region)

    if match is None:
        return {
            "game_name": player,
            "error": "Player not found."
        }

    summoner = await opgg.get_summoner_async(match)

    # Solo/Duo rank
    solo_rank = None

    for league in summoner.league_stats or []:
        if (
            league.game_type == Queue.SOLO.value
            and league.tier_info
            and league.tier_info.tier
        ):
            solo_rank = {
                "tier": league.tier_info.tier,
                "division": league.tier_info.division
            }
            break

    # Top five most-played champions
    most_champions = []
    champion_game_type = None

    if summoner.most_champions:
        champion_game_type = summoner.most_champions.game_type

        stats = summoner.most_champions.champion_stats or []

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

    player_data = {
        "game_name": summoner.game_name,
        "tagline": summoner.tagline,
        "solo_rank": solo_rank,
        "most_champions": most_champions,
        "champion_game_type": champion_game_type
    }

    # Most-played role for View Team
    if view_team:
        try:
            role_data = await asyncio.wait_for(
                get_most_played_role(opgg, match),
                timeout=10
            )

            player_data.update(role_data)

        except Exception:
            logger.exception("Role lookup failed")

            player_data.update({
                "most_played_role": "Unavailable",
                "role_percentage": None,
                "role_sample_size": 0
            })

    return player_data


async def fetch_opponents(link, view_team=False):
    region, players = parse_opgg_link(
        link,
        require_five=not view_team
    )

    opponents = []

    async with OPGG() as opgg:
        champions = await asyncio.wait_for(
            opgg.get_all_champions_async(),
            timeout=20
        )

        champion_names = {
            champion.id: champion.name
            for champion in champions
        }

        for player in players:
            try:
                profile = await asyncio.wait_for(
                    get_player_profile(
                        opgg,
                        player,
                        region,
                        champion_names,
                        view_team
                    ),
                    timeout=35
                )

                opponents.append(profile)

            except Exception as error:
                logger.exception("Player lookup failed")

                opponents.append({
                    "game_name": player,
                    "error": (
                        "Unable to retrieve player information. "
                        f"({type(error).__name__})"
                    )
                })

    if view_team:
        return opponents

    return select_opponent_champions(opponents)


def get_opponents(link):
    return asyncio.run(
        asyncio.wait_for(
            fetch_opponents(link),
            timeout=210
        )
    )


def get_team_profiles(link):
    return asyncio.run(
        asyncio.wait_for(
            fetch_opponents(link, view_team=True),
            timeout=210
        )
    )