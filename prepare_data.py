
from pathlib import Path
import random
import pandas as pd

# Dataset preparation settings
INPUT_FILE = Path("dataset/tickets_synthetic.csv")
OUTPUT_FOLDER = Path("dataset")

SEED = 42
TEST_SCENARIOS_PER_CATEGORY = 2

EXPECTED_CATEGORIES = [
    "Account Access",
    "Billing",
    "Technical Support"
]


def main():
    # Load the generated dataset
    df = pd.read_csv(INPUT_FILE)

    # Check required columns
    required_columns = {
        "text",
        "category",
        "scenario_id",
        "pattern_family"
    }

    missing_columns = required_columns - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing columns: {missing_columns}"
        )

    # Basic data validation
    if df[list(required_columns)].isna().any().any():
        raise ValueError("Dataset contains missing values.")

    if df["text"].str.strip().eq("").any():
        raise ValueError("Dataset contains empty messages.")

    if df["text"].duplicated().any():
        raise ValueError("Dataset contains duplicate messages.")

    # Verify expected categories
    actual_categories = sorted(df["category"].unique())
    expected_categories = sorted(EXPECTED_CATEGORIES)

    if actual_categories != expected_categories:
        raise ValueError(
            f"Unexpected categories: {actual_categories}"
        )

    # Select complete scenarios for testing.
    # Scenarios are selected separately within each category.
    rng = random.Random(SEED)
    test_scenarios = {}

    for category in EXPECTED_CATEGORIES:
        scenarios = sorted(
            df.loc[
                df["category"] == category,
                "scenario_id"
            ].unique()
        )

        if len(scenarios) <= TEST_SCENARIOS_PER_CATEGORY:
            raise ValueError(
                f"Not enough scenarios for {category}."
            )

        test_scenarios[category] = set(
            rng.sample(
                scenarios,
                TEST_SCENARIOS_PER_CATEGORY
            )
        )

    # Mark entire scenarios as training or testing
    is_test = df.apply(
        lambda row: row["scenario_id"]
        in test_scenarios[row["category"]],
        axis=1
    )

    train_df = df.loc[~is_test].copy()
    test_df = df.loc[is_test].copy()

    # Check that no category-scenario group appears in both sets
    train_groups = set(
        zip(train_df["category"], train_df["scenario_id"])
    )

    test_groups = set(
        zip(test_df["category"], test_df["scenario_id"])
    )

    if train_groups & test_groups:
        raise ValueError(
            "Scenario leakage detected between datasets."
        )

    # Save the datasets
    train_df.to_csv(
        OUTPUT_FOLDER / "train.csv",
        index=False
    )

    test_df.to_csv(
        OUTPUT_FOLDER / "test.csv",
        index=False
    )

    # Display results
    print("\nDATASET SPLIT COMPLETED")
    print("-----------------------")

    print("\nTraining records:", len(train_df))
    print("Testing records:", len(test_df))

    print("\nTraining distribution:")
    print(train_df["category"].value_counts())

    print("\nTesting distribution:")
    print(test_df["category"].value_counts())

    print("\nReserved test scenarios:")
    for category, scenarios in test_scenarios.items():
        print(f"{category}: {sorted(scenarios)}")

    print("\nScenario overlap:", len(train_groups & test_groups))

    print("\nFiles saved:")
    print("dataset/train.csv")
    print("dataset/test.csv")


if __name__ == "__main__":
    main()
