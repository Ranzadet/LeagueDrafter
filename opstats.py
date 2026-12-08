import asyncio
import json

from opgg.opgg import OPGG


async def main():
    async with OPGG() as opgg:

        stats = await opgg.get_champion_stats_async()

        champions = await opgg.get_all_champions_async()

        champion_names = {
            champion.id: champion.name
            for champion in champions
        }

        # Write JSON file
        with open("champion_stats.json", "w", encoding="utf-8") as file:
            json.dump(
                stats,
                file,
                indent=4,
                ensure_ascii=False,
                default=lambda obj: obj.model_dump(mode="json")
            )

        # Open JSON file
        with open("champion_stats.json", "r", encoding="utf-8") as file:
            data = json.load(file)

        champion_id = 910

        print("Champion ID:", champion_id)
        print("Champion Name:", champion_names.get(champion_id))

        for champion in data:
            if str(champion.get("id", champion.get("champion_id"))) == str(champion_id):
                print(json.dumps(champion, indent=4))


asyncio.run(main())