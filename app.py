from io import BytesIO
from pathlib import Path

import joblib
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS


# --------------------------------------------------
# 1. Application configuration
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model" / "ticketsense_model.joblib"

MAX_TICKET_CHARS = 2000
MAX_BATCH_ROWS = 500
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
REVIEW_THRESHOLD = 60.0  # Initial review threshold; tune using representative validation data.

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
CORS(app, resources={r"/api/*": {"origins": "http://localhost:5173"}})


# --------------------------------------------------
# 2. Load the trained Pipeline once at startup
# --------------------------------------------------

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Trained model not found at: {MODEL_PATH}. "
        "Run train_model.py before starting the application."
    )

model = joblib.load(MODEL_PATH)

print("TicketSense model loaded successfully.")
print(f"Low-confidence review threshold: {REVIEW_THRESHOLD:.0f}%")


# --------------------------------------------------
# 3. Shared prediction and explanation helpers
# --------------------------------------------------

def classify_texts(texts, include_explanations=False):
    """Classify a list of validated ticket messages with the saved Pipeline."""
    predictions = model.predict(texts)
    probability_matrix = model.predict_proba(texts)
    classes = [str(category) for category in model.classes_]

    results = []
    for text, prediction, probabilities in zip(texts, predictions, probability_matrix):
        probability_map = {
            category: round(float(probability) * 100, 2)
            for category, probability in zip(classes, probabilities)
        }
        confidence = max(probability_map.values()) if probability_map else 0.0

        result = {
            "success": True,
            "category": str(prediction),
            "confidence": round(float(confidence), 2),
            "probabilities": probability_map,
            "review_required": float(confidence) < REVIEW_THRESHOLD,
            "review_threshold": REVIEW_THRESHOLD,
        }

        if include_explanations:
            result["explanation"] = explain_prediction(text, str(prediction))

        results.append(result)

    return results


def explain_prediction(text, predicted_category):
    """Return the strongest positive/negative TF-IDF feature contributions.

    These are model feature contributions for the selected class score. They are
    useful indicators, not causal explanations or proof of human reasoning.
    """
    try:
        vectorizer = model.named_steps["tfidf"]
        classifier = model.named_steps["classifier"]
        transformed = vectorizer.transform([text])
        feature_names = vectorizer.get_feature_names_out()
        class_names = [str(value) for value in classifier.classes_]

        if predicted_category not in class_names:
            return {"supporting_terms": [], "opposing_terms": [], "message": "No explanation is available for this category."}

        class_index = class_names.index(predicted_category)
        weights = classifier.coef_[class_index]
        contributions = transformed.multiply(weights).toarray().ravel()
        active_indices = transformed.indices

        active_features = [
            (str(feature_names[index]), float(contributions[index]))
            for index in active_indices
        ]

        supporting = sorted(
            [(term, value) for term, value in active_features if value > 0],
            key=lambda item: item[1],
            reverse=True,
        )[:5]
        opposing = sorted(
            [(term, value) for term, value in active_features if value < 0],
            key=lambda item: item[1],
        )[:3]

        if not supporting and not opposing:
            message = "No strong learned vocabulary features matched this message."
        else:
            message = "These are the strongest TF-IDF feature contributions to the predicted category score."

        return {
            "supporting_terms": [
                {"term": term, "contribution": round(value, 5)}
                for term, value in supporting
            ],
            "opposing_terms": [
                {"term": term, "contribution": round(value, 5)}
                for term, value in opposing
            ],
            "message": message,
            "note": "Feature contributions indicate how text features influence the model's class score; they are not causal explanations.",
        }
    except (KeyError, AttributeError, IndexError, ValueError) as exc:
        app.logger.exception("Could not generate prediction explanation: %s", exc)
        return {
            "supporting_terms": [],
            "opposing_terms": [],
            "message": "An explanation could not be generated for this prediction.",
        }


# --------------------------------------------------
# 4. Basic application and health endpoints
# --------------------------------------------------

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "Welcome to TicketSense API",
        "status": "running",
    })


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "healthy",
        "model_loaded": True,
        "categories": [str(category) for category in model.classes_],
        "review_threshold": REVIEW_THRESHOLD,
    })


# --------------------------------------------------
# 5. Single-ticket classification endpoint
# --------------------------------------------------

@app.route("/api/classify", methods=["POST"])
def classify_ticket():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"success": False, "error": "A valid JSON request is required."}), 400

    ticket_text = data.get("text")
    if not isinstance(ticket_text, str):
        return jsonify({"success": False, "error": "Ticket text must be provided as a string."}), 400

    ticket_text = ticket_text.strip()
    if not ticket_text:
        return jsonify({"success": False, "error": "Please enter a support ticket message."}), 400
    if len(ticket_text) > MAX_TICKET_CHARS:
        return jsonify({"success": False, "error": f"Ticket message cannot exceed {MAX_TICKET_CHARS} characters."}), 400

    include_explanation = data.get("explain", False) is True
    result = classify_texts([ticket_text], include_explanations=include_explanation)[0]
    return jsonify(result)


# --------------------------------------------------
# 6. Batch CSV classification endpoint
# --------------------------------------------------

@app.route("/api/classify/batch", methods=["POST"])
def classify_batch():
    uploaded_file = request.files.get("file")

    if uploaded_file is None or not uploaded_file.filename:
        return jsonify({"success": False, "error": "Please choose a CSV file to upload."}), 400
    if not uploaded_file.filename.lower().endswith(".csv"):
        return jsonify({"success": False, "error": "Only CSV files are supported."}), 400

    try:
        file_bytes = uploaded_file.read()
        if not file_bytes:
            return jsonify({"success": False, "error": "The uploaded CSV file is empty."}), 400
        dataframe = pd.read_csv(BytesIO(file_bytes), dtype=str, keep_default_na=False, encoding="utf-8-sig")
    except (UnicodeDecodeError, pd.errors.ParserError, ValueError) as exc:
        return jsonify({"success": False, "error": f"Could not read the CSV file: {exc}"}), 400

    dataframe.columns = [str(column).strip() for column in dataframe.columns]
    if "text" not in dataframe.columns:
        return jsonify({"success": False, "error": "The CSV must contain a column named 'text'."}), 400

    total_rows = len(dataframe)
    if total_rows == 0:
        return jsonify({"success": False, "error": "The CSV contains a header but no ticket rows."}), 400
    if total_rows > MAX_BATCH_ROWS:
        return jsonify({
            "success": False,
            "error": f"The CSV contains {total_rows} rows. The current limit is {MAX_BATCH_ROWS} tickets per upload.",
        }), 400

    valid_rows = []
    skipped = []
    for dataframe_index, row in dataframe.iterrows():
        row_number = int(dataframe_index) + 2  # Account for the CSV header row.
        text_value = str(row.get("text", "")).strip()

        if not text_value:
            skipped.append({"row_number": row_number, "reason": "Ticket text is blank."})
        elif len(text_value) > MAX_TICKET_CHARS:
            skipped.append({
                "row_number": row_number,
                "reason": f"Ticket text exceeds {MAX_TICKET_CHARS} characters.",
            })
        else:
            valid_rows.append((row_number, text_value, {str(key): str(value) for key, value in row.to_dict().items()}))

    results = []
    if valid_rows:
        predictions = classify_texts([item[1] for item in valid_rows])
        for (row_number, text_value, source_fields), prediction in zip(valid_rows, predictions):
            results.append({
                "row_number": row_number,
                "text": text_value,
                "source_fields": source_fields,
                "category": prediction["category"],
                "confidence": prediction["confidence"],
                "probabilities": prediction["probabilities"],
                "review_required": prediction["review_required"],
                "review_threshold": prediction["review_threshold"],
            })

    category_counts = {
        str(category): sum(1 for result in results if result["category"] == str(category))
        for category in model.classes_
    }
    review_count = sum(1 for result in results if result["review_required"])

    return jsonify({
        "success": True,
        "filename": uploaded_file.filename,
        "total_rows": total_rows,
        "processed_count": len(results),
        "skipped_count": len(skipped),
        "skipped_rows": skipped,
        "review_count": review_count,
        "review_threshold": REVIEW_THRESHOLD,
        "category_counts": category_counts,
        "results": results,
    })


# --------------------------------------------------
# 7. Upload-size error response
# --------------------------------------------------

@app.errorhandler(413)
def upload_too_large(_error):
    return jsonify({
        "success": False,
        "error": f"The uploaded file is too large. Maximum size is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
    }), 413


# --------------------------------------------------
# 8. Run Flask development server
# --------------------------------------------------

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
