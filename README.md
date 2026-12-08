# LeagueDrafter
Draft planning tool for League of Legends
5v5 Competitive Format

Run `python test.py` from the project directory, then open
`http://127.0.0.1:8000` in your browser. The local Flask server handles
OP.GG lookups; opponent results are saved in browser localStorage under
`draft-assistant-opponent-data`.

On the Team Profile page, import a five-player OP.GG multisearch link to
refresh seasonal games and each player's top-five champion games and win
rates. Assign the imported accounts to roles; comfort ratings remain manual.
Draft scores blend each player's champion win rate with the OP.GG general
win rate, weighted by games played on that champion.
