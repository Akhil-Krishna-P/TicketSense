
from pathlib import Path

import joblib
import pandas as pd

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)
from sklearn.pipeline import Pipeline


# --------------------------------------------------
# 1. Project paths and category labels
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

TRAIN_PATH = BASE_DIR / "dataset" / "train.csv"
TEST_PATH = BASE_DIR / "dataset" / "test.csv"
MODEL_DIR = BASE_DIR / "model"

MODEL_PATH = MODEL_DIR / "ticketsense_model.joblib"

LABELS = [
    "Account Access",
    "Billing",
    "Technical Support"
]


# --------------------------------------------------
# 2. Load and validate the datasets
# --------------------------------------------------

train_df = pd.read_csv(TRAIN_PATH)
test_df = pd.read_csv(TEST_PATH)

required_columns = {"text", "category"}

for name, dataframe in [
    ("Training", train_df),
    ("Testing", test_df)
]:
    missing_columns = required_columns - set(dataframe.columns)

    if missing_columns:
        raise ValueError(
            f"{name} dataset is missing columns: {missing_columns}"
        )

    if dataframe["text"].isna().any() or dataframe["category"].isna().any():
        raise ValueError(f"{name} dataset contains missing values.")

    if dataframe["text"].astype(str).str.strip().eq("").any():
        raise ValueError(f"{name} dataset contains empty ticket messages.")

    unexpected_labels = set(dataframe["category"]) - set(LABELS)

    if unexpected_labels:
        raise ValueError(
            f"{name} dataset contains unexpected categories: "
            f"{unexpected_labels}"
        )

    if not set(LABELS).issubset(set(dataframe["category"])):
        raise ValueError(
            f"{name} dataset does not contain all three categories."
        )


X_train = train_df["text"].astype(str)
y_train = train_df["category"]

X_test = test_df["text"].astype(str)
y_test = test_df["category"]


# --------------------------------------------------
# 3. Build the machine learning Pipeline
# --------------------------------------------------

model = Pipeline([
    (
        "tfidf",
        TfidfVectorizer(
            ngram_range=(1, 2),
            sublinear_tf=True
        )
    ),
    (
        "classifier",
        LogisticRegression(
            max_iter=1000,
            random_state=42
        )
    )
])


# --------------------------------------------------
# 4. Train the model
# --------------------------------------------------

print("\nTRAINING TICKETSENSE MODEL")
print("--------------------------")

model.fit(X_train, y_train)

print("Model training completed.")


# --------------------------------------------------
# 5. Evaluate the model
# --------------------------------------------------

predictions = model.predict(X_test)

accuracy = accuracy_score(y_test, predictions)

report = classification_report(
    y_test,
    predictions,
    labels=LABELS,
    target_names=LABELS,
    zero_division=0
)

matrix = confusion_matrix(
    y_test,
    predictions,
    labels=LABELS
)


# --------------------------------------------------
# 6. Save the model and evaluation results
# --------------------------------------------------

MODEL_DIR.mkdir(parents=True, exist_ok=True)

joblib.dump(model, MODEL_PATH)

predictions_df = test_df.copy()
predictions_df["predicted_category"] = predictions

predictions_df.to_csv(
    MODEL_DIR / "test_predictions.csv",
    index=False
)

confusion_df = pd.DataFrame(
    matrix,
    index=LABELS,
    columns=LABELS
)

confusion_df.index.name = "Actual Category"

confusion_df.to_csv(
    MODEL_DIR / "confusion_matrix.csv"
)

evaluation_text = (
    f"Accuracy: {accuracy:.4f}\n\n"
    f"Classification Report:\n{report}\n"
    f"Confusion Matrix:\n{confusion_df}\n"
)

(MODEL_DIR / "evaluation_report.txt").write_text(
    evaluation_text,
    encoding="utf-8"
)


# --------------------------------------------------
# 7. Display evaluation results
# --------------------------------------------------

print("\nMODEL EVALUATION")
print("----------------")

print(f"Accuracy: {accuracy * 100:.2f}%")

print("\nClassification Report:")
print(report)

print("\nConfusion Matrix:")
print(confusion_df)

print("\nFILES SAVED")
print("-----------")
print(f"Trained model: {MODEL_PATH}")
print("Evaluation report: model/evaluation_report.txt")
print("Confusion matrix: model/confusion_matrix.csv")
print("Test predictions: model/test_predictions.csv")

print("\nModel training and evaluation completed successfully.")
