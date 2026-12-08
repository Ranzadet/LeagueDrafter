from pathlib import Path

from flask import Flask, request, jsonify, send_from_directory
from opggtest import get_opponents
from draft_engine import generate_draft, get_base_winrates


BASE_DIR = Path(__file__).resolve().parent

app = Flask(__name__, static_folder=None)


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
        return jsonify({"error": "Link is too long."}), 400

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
@app.route("/api/draft", methods=["POST"])
def draft():
    data = request.get_json()

    try:
        print("Loading base win rates...")

        base_winrates = get_base_winrates()

        print("Calculating draft...")

        result = generate_draft(
            data["our_team"],
            data["enemy_team"],
            data["style"],
            data["side"],
            base_winrates
        )

        print("Draft successfully generated.")

        return jsonify(result)

    except Exception as error:
        import traceback
        traceback.print_exc()

        return jsonify({
            "error": str(error)
        }), 502
if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=8000,
        debug=True
    )