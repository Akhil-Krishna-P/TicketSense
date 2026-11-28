# TicketSense

**TicketSense** is a full-stack machine-learning application that classifies support ticket messages into three categories: **Account Access**, **Billing**, and **Technical Support**.

The frontend is built with React and Vite. A Python Flask API loads a trained scikit-learn pipeline and returns the predicted category, the model's estimated confidence, and probabilities for all three categories.

> **Project status:** Educational/portfolio prototype. The current model was trained and evaluated using a purpose-built synthetic dataset. The reported scores should not be interpreted as expected performance on real customer-support traffic.

## Features

- Classifies support-ticket text into Account Access, Billing, or Technical Support.
- Displays the predicted category, highest class probability, and probabilities for all three categories.
- React interface with responsive layout.
- Light, dark, and system theme selection.
- Expandable "How classification works" explanations.
- Input validation and API error handling.
- Flask REST API backed by a saved TF-IDF + Logistic Regression pipeline.

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React, JavaScript, CSS |
| Frontend tooling | Vite, npm |
| Backend | Python, Flask, Flask-CORS |
| Data handling | pandas, NumPy |
| Machine learning | scikit-learn, TF-IDF, Logistic Regression |
| Model persistence | Joblib |

## Project structure

```text
TicketSense/
├── app.py
├── generate_dataset.py
├── prepare_data.py
├── train_model.py
├── validate_model.py
├── requirements.txt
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
    └── src/
```

The generated dataset and saved model are included so the application can be run without generating data or training the model first.

## Requirements

- Python (the project was developed with Python 3.14.1)
- Node.js and npm (the project was developed with Node.js 25.9.0 and npm 11.12.1)
- Git

Use compatible, currently supported versions of Python and Node.js if setting up on another machine. The exact Python package versions used in development are recorded in `requirements.txt`; frontend dependencies are recorded in `frontend/package-lock.json`.

## Setup and run locally

Run the backend and frontend in **separate terminal windows**.

### 1. Clone the repository

```bash
git clone https://github.com/<YOUR-GITHUB-USERNAME>/ticketsense.git
cd ticketsense
```

Replace `<YOUR-GITHUB-USERNAME>` with the GitHub username that owns the repository.

### 2. Set up the Flask backend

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

Keep this terminal running.

### 3. Set up the React frontend

Open a second terminal, navigate to the project root, and run:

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

### 4. Stop the development servers

Press `Control + C` in each server's terminal. On macOS, use the **Control** key, not the Command key.

## API endpoints

### `GET /`

Returns a basic API welcome/status response.

### `GET /api/health`

Returns the backend health status and whether the model was loaded.

### `POST /api/classify`

Accepts a JSON object containing the ticket text:

```json
{
  "text": "My subscription payment was charged twice and I need a refund."
}
```

Example response shape (probability values shown are from one observed test request):

```json
{
  "success": true,
  "category": "Billing",
  "confidence": 84.39,
  "probabilities": {
    "Account Access": 7.34,
    "Billing": 84.39,
    "Technical Support": 8.27
  }
}
```

The API accepts ticket messages up to 2,000 characters. The confidence value is the model's estimated probability for its selected category; it is not a guarantee that the prediction is correct.

## Dataset and model methodology

The project uses a purpose-built, programmatically generated synthetic dataset containing 900 ticket messages, balanced across the three categories (300 messages per category).

The data preparation script creates a category-balanced 80/20 split:

- Training set: 720 messages (240 per category).
- Test set: 180 messages (60 per category).
- Scenario groups are kept separate between training and test data to reduce leakage from closely related generated examples.

The scikit-learn Pipeline combines:

1. **TF-IDF Vectorizer** with unigram and bigram features.
2. **Logistic Regression** as the multiclass classifier.

The pipeline is fitted on training text only. The saved pipeline is loaded by Flask for inference.

### Reproduce the dataset and model

Run these commands from the project root with the virtual environment activated:

```bash
python generate_dataset.py
python prepare_data.py
python train_model.py
python validate_model.py
```

These commands regenerate the synthetic dataset, create the train/test split, train and evaluate the model, and run the separate validation set. They overwrite generated dataset/model outputs.

## Evaluation results

The recorded evaluation produced:

| Evaluation | Messages | Correct | Accuracy |
|---|---:|---:|---:|
| Scenario-held-out synthetic test set | 180 | 180 | 100% |
| Separately composed validation set | 15 | 15 | 100% |

Precision, recall, and F1-score were 1.00 for each category on the 180-message test set.

**Important limitations:** The training and test sets were generated from the same synthetic-data process, and the additional validation set is small. Clear category-specific language may make these examples easier to classify than real support requests. These results demonstrate behaviour on the project's current evaluation data only; they do not establish real-world accuracy or production readiness. Testing with a larger, independently sourced and appropriately labelled real-world dataset would be needed before operational use.

## Responsible use

- Do not submit confidential, personal, or sensitive customer information to this prototype.
- Review model predictions before taking action on a support request.
- Do not treat the displayed confidence as certainty.
- The current model and evaluation are intended for learning and demonstration.

## License

No license has been specified. Unless a license is added to this repository, all rights are reserved by the copyright holder by default. Contact the repository owner for permission to reuse or distribute this project.
