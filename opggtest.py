import asyncio
from urllib.parse import urlsplit, parse_qs

from opgg.opgg import OPGG
from opgg.params import Region, Queue, SearchReturnType


def parse_opgg_link(link):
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

    if len(set(p.casefold() for p in players)) != len(players):
        raise ValueError("Duplicate players.")

    for player in players:
        name, separator, tag = player.partition("#")

        if not separator or not name.strip() or not tag.strip():
            raise ValueError("Enter full Riot IDs.")

    return Region[region], players


async def fetch_opponents(link):
    region, players = parse_opgg_link(link)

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
                    result for result in results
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

            # Top 5 most played champions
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

                    most_champions.append({
                        "id": champion.id,
                        "name": champion_names.get(champion.id)
                                or f"Champion {champion.id}",
                        "play": champion.play,
                        "win": champion.win,
                        "lose": champion.lose
                    })

            # Store player information
            opponents.append({
                "game_name": summoner.game_name,
                "tagline": summoner.tagline,
                "solo_rank": solo_rank,
                "most_champions": most_champions,
                "champion_game_type": champion_game_type
            })

    return opponents

def get_opponents(link):
    return asyncio.run(
        asyncio.wait_for(fetch_opponents(link), timeout=60)
    )

if __name__ == "__main__":
    link = "https://op.gg/lol/multisearch/na?summoners=Husbando%23Wifey%2Cincelwarrior67%23chud%2CGoruk%231864%2CRanzadet%23NA1%2CAsteroo%2340k"
    opponents = get_opponents(link)
    print(opponents)