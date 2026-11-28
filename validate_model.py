
from pathlib import Path

import joblib
import pandas as pd

from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)


# Project paths
BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "model" / "ticketsense_model.joblib"
DATASET_DIR = BASE_DIR / "dataset"
MODEL_DIR = BASE_DIR / "model"

LABELS = [
    "Account Access",
    "Billing",
    "Technical Support"
]


# Independently composed validation tickets
validation_tickets = [
    # Account Access
    {
        "text": "I reset my password yesterday, but the portal still says my credentials are invalid.",
        "category": "Account Access"
    },
    {
        "text": "After approving the sign-in on my phone, the browser sends me back to the authentication page instead of opening the workspace.",
        "category": "Account Access"
    },
    {
        "text": "My account was locked after several unsuccessful attempts. I need it unlocked so I can sign in.",
        "category": "Account Access"
    },
    {
        "text": "I replaced my phone and no longer have access to the authenticator app linked to my profile.",
        "category": "Account Access"
    },
    {
        "text": "The activation link in my welcome email says it has already expired, so I cannot finish creating my account.",
        "category": "Account Access"
    },

    # Billing
    {
        "text": "The subscription renewal was charged to my card twice this morning.",
        "category": "Billing"
    },
    {
        "text": "Our latest invoice has the wrong tax registration number and needs to be reissued.",
        "category": "Billing"
    },
    {
        "text": "I ended the subscription before the renewal date, but another monthly fee was taken yesterday.",
        "category": "Billing"
    },
    {
        "text": "The portal says my refund was processed ten days ago, but the amount is still missing from my card statement.",
        "category": "Billing"
    },
    {
        "text": "The checkout total was different from the amount shown on the final receipt.",
        "category": "Billing"
    },

    # Technical Support
    {
        "text": "The analytics page opens, but exporting the report produces an empty spreadsheet.",
        "category": "Technical Support"
    },
    {
        "text": "Since the latest release, clicking Save does nothing and my changes disappear when I leave the page.",
        "category": "Technical Support"
    },
    {
        "text": "Calendar entries created in our scheduling tool are not appearing in the connected calendar.",
        "category": "Technical Support"
    },
    {
        "text": "Notifications arrive only after I refresh the browser, even though alerts are enabled.",
        "category": "Technical Support"
    },
    {
        "text": "The mobile application closes whenever I open a PDF attachment.",
        "category": "Technical Support"
    }
]


# Create and save the independent validation dataset
validation_df = pd.DataFrame(validation_tickets)

DATASET_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)

validation_path = DATASET_DIR / "independent_validation.csv"

validation_df.to_csv(validation_path, index=False)


# Load the previously trained model
model = joblib.load(MODEL_PATH)


# Generate predictions
predictions = model.predict(validation_df["text"])

accuracy = accuracy_score(
    validation_df["category"],
    predictions
)

report = classification_report(
    validation_df["category"],
    predictions,
    labels=LABELS,
    target_names=LABELS,
    zero_division=0
)

matrix = confusion_matrix(
    validation_df["category"],
    predictions,
    labels=LABELS
)


# Save individual predictions
results_df = validation_df.copy()
results_df["predicted_category"] = predictions
results_df["correct"] = (
    results_df["category"] == results_df["predicted_category"]
)

results_path = MODEL_DIR / "independent_validation_results.csv"
results_df.to_csv(results_path, index=False)


# Display results
print("\nINDEPENDENT VALIDATION")
print("----------------------")

print(f"Tickets evaluated: {len(validation_df)}")
print(f"Correct predictions: {results_df['correct'].sum()}")
print(f"Incorrect predictions: {(~results_df['correct']).sum()}")
print(f"Accuracy: {accuracy * 100:.2f}%")

print("\nINDIVIDUAL PREDICTIONS")
print("---------------------")

for _, row in results_df.iterrows():
    status = "CORRECT" if row["correct"] else "INCORRECT"

    print(f"\nTicket: {row['text']}")
    print(f"Expected: {row['category']}")
    print(f"Predicted: {row['predicted_category']}")
    print(f"Result: {status}")

print("\nCLASSIFICATION REPORT")
print("---------------------")
print(report)

print("\nCONFUSION MATRIX")
print("----------------")
print(pd.DataFrame(
    matrix,
    index=LABELS,
    columns=LABELS
))

print("\nSaved validation dataset:")
print(validation_path)

print("\nSaved prediction results:")
print(results_path)
