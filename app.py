
from pathlib import Path

import joblib
from flask import Flask, jsonify, request
from flask_cors import CORS

# -----------------------------------------
# 1. Application configuration
# -----------------------------------------

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model" / "ticketsense_model.joblib"

app = Flask(__name__)
CORS(app, resources={
    r"/api/*": {"origins": "http://localhost:5173"}
})

# -----------------------------------------
# 2. Load the trained machine learning model
# -----------------------------------------

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Trained model not found at: {MODEL_PATH}"
    )

model = joblib.load(MODEL_PATH)

print("TicketSense model loaded successfully.")


# -----------------------------------------
# 3. Home route
# -----------------------------------------

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "Welcome to TicketSense API",
        "status": "running"
    })


# -----------------------------------------
# 4. Health check route
# -----------------------------------------

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "healthy",
        "model_loaded": True
    })


# -----------------------------------------
# 5. Ticket classification route
# -----------------------------------------


@app.route("/api/classify", methods=["POST"])
def classify_ticket():

    # Check whether the request contains JSON
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "error": "A valid JSON request is required."
        }), 400

    # Extract ticket text
    ticket_text = data.get("text")

    if not isinstance(ticket_text, str):
        return jsonify({
            "success": False,
            "error": "Ticket text must be provided as a string."
        }), 400

    ticket_text = ticket_text.strip()

    # Validate empty input
    if not ticket_text:
        return jsonify({
            "success": False,
            "error": "Please enter a support ticket message."
        }), 400

    # Limit excessively long input
    if len(ticket_text) > 2000:
        return jsonify({
            "success": False,
            "error": "Ticket message cannot exceed 2000 characters."
        }), 400

    # Predict the ticket category
    prediction = model.predict([ticket_text])[0]

    # Get the model's class probabilities
    probabilities = model.predict_proba([ticket_text])[0]

    confidence = float(max(probabilities)) * 100

    # Prepare probabilities for all three categories
    category_probabilities = {
        str(category): round(float(probability) * 100, 2)
        for category, probability in zip(
            model.classes_,
            probabilities
        )
    }

    # Return the classification result
    return jsonify({
        "success": True,
        "category": prediction,
        "confidence": round(confidence, 2),
        "probabilities": category_probabilities
    })



# -----------------------------------------
# 6. Run the Flask development server
# -----------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
