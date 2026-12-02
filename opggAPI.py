from opgg.opgg import OPGG
from opgg.params import Region


def main():
    opgg = OPGG()

    results = opgg.search("Koala#fur", Region.NA)

    methods = [attr for attr in dir(results[0])]
    print(methods)
    print(results[0].summoner)


if __name__ == "__main__":
    main()