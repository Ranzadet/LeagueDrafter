from pathlib import Path
from flask import Flask, request, jsonify, send_from_directory
from opggtest import get_opponents, get_team_profiles

BASE_DIR = Path(__file__).resolve().parent

app = Flask(__name__, static_folder=None)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0


@app.route("/")
@app.route("/index.html")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/styles.css")
def css():
    return send_from_directory(BASE_DIR, "styles.css")


@app.route("/main.js")
def javascript():
    return send_from_directory(BASE_DIR, "main.js")


@app.route("/components/<path:filename>")
def components(filename):
    if not filename.endswith(".js"):
        return "", 404

    return send_from_directory(
        BASE_DIR / "components", filename
    )


def lookup_players(lookup_function):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request."}), 400

    link = data.get("link", "")

    if not isinstance(link, str) or not link.strip():
        return jsonify({"error": "Enter an OP.GG link."}), 400

    if len(link) > 4000:
        return jsonify({"error": "Link is too long."}), 400

    try:
        players = lookup_function(link)

        return jsonify({
            "source": "OP.GG",
            "players": players
        })

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except TimeoutError:
        return jsonify({
            "error": "OP.GG request timed out."
        }), 504

    except Exception:
        app.logger.exception("OP.GG lookup failed")

        return jsonify({
            "error": "Unable to retrieve OP.GG information."
        }), 502


@app.route("/api/opponents", methods=["POST"])
def opponents():
    return lookup_players(get_opponents)


@app.route("/api/team", methods=["POST"])
def view_team():
    return lookup_players(get_team_profiles)


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=8000,
        debug=True
    )