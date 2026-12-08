import unittest
from types import SimpleNamespace

from draft_engine import (
    ROLES,
    STYLES,
    ban_score,
    build_pools,
    pick_score,
    win_rate_fraction,
)
from opggtest import normalize_queue, season_total


class CombinedWinrateTests(unittest.TestCase):

    def setUp(self):
        self.players = [
            {
                "name": role,
                "role": role,
                "season_games": 30,
                "most_played_champion": role + "Champ",
                "champions": [{
                    "name": role + "Champ",
                    "comfort": 5,
                    "play": 10,
                    "win_rate": 60,
                }],
            }
            for role in ROLES
        ]
        self.scores = {
            (role + "Champ").lower(): {
                style: 0
                for style in STYLES
            }
            for role in ROLES
        }
        self.rates = {
            (role + "Champ").lower(): 0.5
            for role in ROLES
        }

    def test_build_pools_uses_weighted_player_and_base_rates(self):
        pools, missing = build_pools(
            {"players": self.players},
            self.scores,
            self.rates
        )

        self.assertFalse(missing)
        expected = ((10 * 0.6) + (100 * 0.5)) / 110

        for pool in pools:
            self.assertAlmostEqual(
                pool[0]["combined_winrate"],
                expected
            )

    def test_missing_player_rate_preserves_base_rate(self):
        for player in self.players:
            player["champions"][0]["win_rate"] = None

        pools, _ = build_pools(
            {"players": self.players},
            self.scores,
            self.rates
        )

        for pool in pools:
            self.assertEqual(pool[0]["combined_winrate"], 0.5)

    def test_player_rate_is_parsed_as_a_percentage(self):
        self.assertEqual(
            win_rate_fraction(1, is_percentage=True),
            0.01
        )

    def test_pick_and_ban_scores_use_the_combined_rate(self):
        champion = {
            "styles": {style: 0 for style in STYLES},
            "comfort": 4,
            "estimated_comfort": 2,
            "frequency": 0.05,
            "combined_winrate": 0.55,
        }
        matchups = {
            style: {other_style: 0 for other_style in STYLES}
            for style in STYLES
        }

        self.assertAlmostEqual(pick_score(champion), 0.65)
        self.assertAlmostEqual(
            ban_score(champion, STYLES[0], matchups),
            0.65
        )


class OpggSeasonQueueTests(unittest.TestCase):

    def test_generic_ranked_queue_sums_solo_and_flex_totals(self):
        summoner = SimpleNamespace(league_stats=[
            SimpleNamespace(
                game_type="SOLORANKED",
                win=45,
                lose=52
            ),
            SimpleNamespace(
                game_type="FLEXRANKED",
                win=20,
                lose=10
            ),
            SimpleNamespace(
                game_type="ARENA",
                win=None,
                lose=None
            ),
        ])

        self.assertEqual(normalize_queue("RANKED"), "RANKED")
        self.assertEqual(season_total(summoner, "RANKED"), 127)
        self.assertEqual(season_total(summoner, "SOLORANKED"), 97)
        self.assertEqual(season_total(summoner, "FLEXRANKED"), 30)


if __name__ == "__main__":
    unittest.main()
