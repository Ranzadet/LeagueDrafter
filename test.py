from pathlib import Path

from flask import Flask, request, jsonify, send_from_directory

from opggtest import get_opponents, get_team_profiles
from draft_engine import generate_draft, get_base_winrates


BASE_DIR = Path(__file__).resolve().parent

app = Flask(__name__, static_folder=None)

app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0


@app.route("/")
@app.route("/index.html")
def home():

    return send_from_directory(
        BASE_DIR,
        "index.html"
    )


@app.route("/styles.css")
def css():

    return send_from_directory(
        BASE_DIR,
        "styles.css"
    )


@app.route("/main.js")
def javascript():

    return send_from_directory(
        BASE_DIR,
        "main.js"
    )


@app.route("/components/<path:filename>")
def components(filename):

    if not filename.endswith(".js"):
        return "", 404

    return send_from_directory(
        BASE_DIR / "components",
        filename
    )


@app.route("/api/opponents", methods=["POST"])
def opponents():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request."}), 400

    link = data.get("link", "")

    if not isinstance(link, str) or not link.strip():

        return jsonify({
            "error": "Please enter an OP.GG link."
        }), 400

    if len(link) > 4000:

        return jsonify({
            "error": "Link is too long."
        }), 400

    try:

        players = get_opponents(link)

        return jsonify({
            "source": "OP.GG",
            "players": players
        })

    except ValueError as error:

        return jsonify({
            "error": str(error)
        }), 400

    except TimeoutError:

        return jsonify({
            "error": "OP.GG request timed out."
        }), 504

    except Exception:

        app.logger.exception("OP.GG lookup failed")

        return jsonify({
            "error": "Unable to retrieve OP.GG data."
        }), 502


@app.route("/api/team", methods=["POST"])
def view_team():

    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request."}), 400

    link = data.get("link", "")

    if not isinstance(link, str) or not link.strip():

        return jsonify({
            "error": "Please enter an OP.GG link."
        }), 400

    if len(link) > 4000:
        return jsonify({"error": "Link is too long."}), 400

    try:

        players = get_team_profiles(link)

        return jsonify({
            "source": "OP.GG",
            "players": players
        })

    except ValueError as error:

        return jsonify({
            "error": str(error)
        }), 400

    except TimeoutError:

        return jsonify({
            "error": "OP.GG request timed out."
        }), 504

    except Exception:

        app.logger.exception("Team lookup failed")

        return jsonify({
            "error": "Unable to retrieve team information."
        }), 502


@app.route("/api/draft", methods=["POST"])
def draft():

    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not all(
        key in data
        for key in (
            "our_team",
            "enemy_team",
            "style",
            "side"
        )
    ):

        return jsonify({
            "error": "Invalid draft request."
        }), 400

    try:

        rates = get_base_winrates()

    except Exception as error:

        app.logger.exception("Base win-rate retrieval failed")

        return jsonify({
            "error": f"OP.GG base win-rate retrieval failed: {error}"
        }), 502

    try:

        result = generate_draft(
            data["our_team"],
            data["enemy_team"],
            data["style"],
            data["side"],
            rates
        )

        return jsonify(result)

    except ValueError as error:

        return jsonify({
            "error": str(error)
        }), 400

    except Exception as error:

        app.logger.exception("Draft calculation failed")

        return jsonify({
            "error": f"Draft calculation failed: {error}"
        }), 500


if __name__ == "__main__":

    app.run(
        host="127.0.0.1",
        port=8000,
        debug=True
    )