# TicketSense

**TicketSense** is a full-stack machine-learning prototype for classifying support-ticket messages into three categories: **Account Access**, **Billing**, and **Technical Support**. It combines a React frontend with a Python Flask API that loads a trained scikit-learn pipeline and returns a predicted category, estimated class probabilities, and an optional feature-contribution explanation.

The application supports both single-ticket classification and batch classification from CSV files. Batch results can be searched, filtered, sorted, analysed, and exported.

> **Project status and evaluation note:** TicketSense is an educational and portfolio prototype. The model was trained and evaluated using a purpose-built, programmatically generated synthetic dataset. The reported evaluation scores describe performance on those project datasets only; they must not be interpreted as expected performance on real customer-support traffic or as evidence of production readiness.

## Features

### Single-ticket classification

- Classifies one support-ticket message as Account Access, Billing, or Technical Support.
- Displays the predicted category, the highest class probability, and probability estimates for all three categories.
- Provides input validation, a 2,000-character message limit, loading feedback, and API error handling.
- Offers an optional **“Why this prediction?”** explanation. When requested, the backend reports the strongest positive and negative TF-IDF feature contributions to the predicted Logistic Regression class score. These are model feature contributions, not causal explanations.
- Flags predictions below the initial 60% probability threshold with **Human review recommended**. This is a configurable prototype rule, not a statistically calibrated confidence threshold.

### Batch classification and export

- Uploads a CSV containing multiple support-ticket messages.
- Requires a column named `text`. Other input columns are retained with each result, so columns such as `ticket_id` or `id` can be carried through to the export.
- Processes up to 500 rows per upload, with a 5 MB upload-size limit and a 2,000-character limit per message.
- Reports blank or over-length ticket messages as skipped rows, with the CSV row number and reason.
- Displays processed-ticket counts, skipped-row counts, average model confidence, review-required counts, and category distribution.
- Supports text/ID search, category filtering, review-status filtering, and sorting by original order, confidence, or category.
- Exports all classified results or only the currently filtered results to CSV.
- Includes a sample CSV download in the interface.

### Interface and usability

- Responsive React interface for desktop, tablet, and mobile layouts.
- Light, Dark, and System theme options. System is the default; a manual preference is retained in browser storage.
- Expandable **How classification works** explanations.
- Optional explanations for individual results, so users are not required to open them for every prediction.

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React, JavaScript, CSS |
| Frontend tooling | Vite, npm |
| Backend | Python, Flask, Flask-CORS |
| Data handling | pandas, NumPy |
| Machine learning | scikit-learn, TF-IDF, Logistic Regression |
| Model persistence | Joblib |
| Batch input/output | CSV |

## Project structure

```text
TicketSense/
├── app.py
├── generate_dataset.py
├── prepare_data.py
├── train_model.py
├── validate_model.py
├── requirements.txt
├── README.md
├── dataset/
│   ├── tickets_synthetic.csv
│   ├── train.csv
│   ├── test.csv
│   └── independent_validation.csv
├── model/
│   ├── ticketsense_model.joblib
│   ├── evaluation_report.txt
│   ├── confusion_matrix.csv
│   ├── test_predictions.csv
│   └── independent_validation_results.csv
└── frontend/
    ├── package.json
    ├── package-lock.json
    ├── index.html
    ├── public/
    │   └── ticketsense-logo.png
    └── src/
        ├── App.jsx
        ├── App.css
        ├── index.css
        └── main.jsx
```

The generated dataset, split files, evaluation outputs, and saved model are included in the repository so the application can be run without generating the data or training the model first. The `.venv/` and `frontend/node_modules/` directories should not be committed.

## Requirements

- Python 3 (developed and tested with Python 3.14.1)
- Node.js (developed with Node.js 25.9.0)
- npm (developed with npm 11.12.1)
- Git

Use compatible versions on other machines. Python package versions used for the project are recorded in `requirements.txt`; frontend dependencies and their lockfile are recorded in `frontend/package-lock.json`.

## Setup and run locally

Run the Flask backend and React frontend in **separate terminal windows**. The commands below assume macOS or another Unix-like shell. On Windows, activate the virtual environment using the appropriate command for your shell.

### 1. Clone the repository

```bash
git clone https://github.com/<YOUR-GITHUB-USERNAME>/TicketSense.git
cd TicketSense
```

Replace `<YOUR-GITHUB-USERNAME>` with the GitHub username that owns the repository. If your repository URL differs, use the clone URL shown on its GitHub page.

### 2. Set up and start the Flask backend

From the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python app.py
```

The backend runs at:

```text
http://127.0.0.1:5000
```

Keep this terminal running. The API loads the existing model from `model/ticketsense_model.joblib` when the application starts. If that file is missing, run the dataset and model preparation commands in the **Reproduce the dataset and model** section.

### 3. Set up and start the React frontend

Open a second terminal, navigate to the project root if necessary, and run:

```bash
cd frontend
npm install
npm run dev
```

Vite prints the local frontend address, normally:

```text
http://localhost:5173
```

Open that address in your browser. Keep this terminal running too.

The frontend currently sends API requests to `http://127.0.0.1:5000/api`. Flask-CORS is configured to permit the local Vite origin `http://localhost:5173` for development.

### 4. Stop the development servers

Press **Control + C** in each server terminal. On macOS, use the **Control** key, not the Command key.

## API endpoints

### `GET /`

Returns a basic API welcome/status response.

### `GET /api/health`

Returns the backend health status, model-loaded indicator, available categories, and low-confidence review threshold.

### `POST /api/classify`

Accepts a JSON object containing the ticket text. The optional `explain` field requests a feature-contribution explanation.

Request:

```json
{
  "text": "My subscription payment was charged twice and I need a refund.",
  "explain": false
}
```

Example response shape (probability values are from one observed test request):

```json
{
  "success": true,
  "category": "Billing",
  "confidence": 84.39,
  "probabilities": {
    "Account Access": 7.34,
    "Billing": 84.39,
    "Technical Support": 8.27
  },
  "review_required": false,
  "review_threshold": 60.0
}
```

To request an explanation, set `explain` to `true`. The response then includes an `explanation` object with supporting and opposing terms and their feature contributions. The explanation is optional and is generated only when requested.

The API accepts ticket messages up to 2,000 characters. The confidence value is the model's estimated probability for its selected category; it is not a guarantee that the prediction is correct.

### `POST /api/classify/batch`

Accepts a CSV file as multipart form data using the field name `file`.

Example using `curl`:

```bash
curl -X POST http://127.0.0.1:5000/api/classify/batch \
  -F "file=@sample-tickets.csv"
```

The CSV must contain a `text` column. Other columns are retained in each result and can be included in the exported CSV. The endpoint returns the original row number, ticket text, source fields, predicted category, confidence, category probabilities, review flag, and skipped-row details.

Current upload limits:

- Maximum file size: 5 MB.
- Maximum rows: 500 per upload.
- Maximum ticket-message length: 2,000 characters.
- Blank or over-length messages are skipped and reported rather than classified.

## Dataset and model methodology

### Dataset

The project uses a purpose-built, programmatically generated synthetic dataset containing 900 ticket messages, balanced across the three categories (300 messages per category). The dataset includes the message text, category label, scenario identifier, and pattern-family information.

The data was generated because the project required the three target categories to align with the selected support-ticket classification problem. The generated data is not a collection of real customer-support conversations. Its patterns and wording may be more regular than real-world tickets.

### Train-test split

The data preparation script creates a category-balanced 80/20 split:

- Training set: 720 messages (240 per category).
- Test set: 180 messages (60 per category).

The split reserves entire scenario groups for testing, so messages from a given scenario are not shared across the training and test sets. This is a scenario-grouped, category-balanced split. It is **not** implemented using scikit-learn's conventional `train_test_split(stratify=y)` function; the report should describe the method as implemented rather than claim that function was used.

### Text features and classifier

The scikit-learn Pipeline combines:

1. **TF-IDF Vectorizer** with unigram and bigram features (`ngram_range=(1, 2)`) and sublinear term frequency.
2. **Logistic Regression** as the multiclass classifier.

The Pipeline is fitted on training text only. During evaluation and inference, the fitted TF-IDF vectorizer transforms new messages using the vocabulary and inverse-document-frequency weights learned from the training data. This keeps test messages out of vectorizer fitting and helps prevent data leakage.

The complete fitted Pipeline is saved with Joblib at `model/ticketsense_model.joblib` and loaded by Flask when the API starts.

### Low-confidence review indicator

The current prototype uses an initial threshold of **60%**. A prediction below this value is marked `review_required` and shown to the user as requiring human review. This threshold is configurable in `app.py` as `REVIEW_THRESHOLD`. It is a simple prototype rule, not a threshold calibrated against a representative real-world validation dataset.

### Optional prediction explanations

When requested, the backend uses the fitted TF-IDF representation and Logistic Regression coefficients to list the strongest positive and negative feature contributions for the predicted class score. These terms help inspect which learned text features influenced the class score. They should not be treated as causal explanations or as proof of the model's reasoning.

## Reproduce the dataset and model

Run these commands from the project root with the virtual environment activated:

```bash
python generate_dataset.py
python prepare_data.py
python train_model.py
python validate_model.py
```

These commands regenerate the synthetic dataset, create the scenario-grouped train/test split, train and evaluate the Pipeline, and run the separate validation set. They overwrite generated dataset and model outputs. The application can be run without executing these commands when the included dataset and saved model files are present.

## Evaluation results

The recorded project evaluation produced:

| Evaluation | Messages | Correct | Accuracy |
|---|---:|---:|---:|
| Scenario-held-out synthetic test set | 180 | 180 | 100% |
| Separately composed validation set | 15 | 15 | 100% |

On the 180-message test set, precision, recall, and F1-score were 1.00 for each category. The confusion matrix contained 60 correct predictions for each category and no misclassifications.

**Interpretation and limitations:** The training and test sets were generated by the same synthetic-data process, even though scenario groups were separated. The additional validation set contains only 15 separately composed messages and is not a large, externally sourced real-world benchmark. Clear category-specific language may make these examples easier to classify than real support requests, which may be ambiguous, mixed-category, misspelled, incomplete, or domain-specific. These results demonstrate behaviour on the project's current evaluation data only; they do not establish real-world accuracy, probability calibration, or production readiness. A larger, independently sourced and appropriately labelled real-world dataset would be needed for stronger external evaluation.

## Responsible use and current limitations

- Do not submit confidential, personal, or sensitive customer information to this prototype.
- Review predictions before using them to route or act on a support request, especially when the review indicator is displayed.
- Do not treat the displayed probability as certainty or as a calibrated measure of correctness.
- The batch feature classifies and exports uploaded records; it does not create a persistent ticket-management system or automatically assign tickets to employees.
- The application does not automatically collect tickets from email, websites, or external helpdesk platforms.
- The prototype does not resolve customer issues or replace human support personnel.
- The current model and evaluation are intended for learning and demonstration.

## License

No license has been specified. Unless a license is added to this repository, all rights are reserved by the copyright holder by default. Contact the repository owner for permission to reuse or distribute this project.
