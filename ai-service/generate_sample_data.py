
import csv
import random
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


# Dataset configuration
RANDOM_SEED = 42
NUMBER_OF_DAYS = 65

CROPS = ["Tomato", "Carrot", "Potato", "Cabbage"]

GRADES = ["Grade A", "Grade B"]

DISTRICTS = [
    "Badulla",
    "Nuwara Eliya",
    "Kandy",
    "Colombo",
    "Kurunegala",
]

SOURCE = "Synthetic sample data"

OUTPUT_FILE = Path(__file__).resolve().parent / "sample_market_data.csv"

FIELD_NAMES = [
    "crop",
    "grade",
    "district",
    "date",
    "demand_kg",
    "price_per_kg",
    "source",
]

# Synthetic base values for demonstration only
BASE_PRICES = {
    "Tomato": 250,
    "Carrot": 320,
    "Potato": 280,
    "Cabbage": 180,
}

BASE_DEMAND = {
    "Tomato": 500,
    "Carrot": 350,
    "Potato": 600,
    "Cabbage": 400,
}


def generate_sample_data():
    rng = random.Random(RANDOM_SEED)

    today = datetime.now(ZoneInfo("Asia/Colombo")).date()

    start_date = today - timedelta(days=NUMBER_OF_DAYS - 1)

    row_count = 0

    with OUTPUT_FILE.open(
        mode="w",
        newline="",
        encoding="utf-8",
    ) as csv_file:

        writer = csv.DictWriter(
            csv_file,
            fieldnames=FIELD_NAMES,
        )

        writer.writeheader()

        for day_offset in range(NUMBER_OF_DAYS):

            current_date = start_date + timedelta(days=day_offset)

            for crop in CROPS:
                for grade in GRADES:
                    for district in DISTRICTS:

                        grade_factor = (
                            1.0 if grade == "Grade A" else 0.8
                        )

                        demand_kg = round(
                            max(
                                0,
                                BASE_DEMAND[crop]
                                * grade_factor
                                * rng.uniform(0.7, 1.3),
                            ),
                            3,
                        )

                        price_per_kg = round(
                            max(
                                0,
                                BASE_PRICES[crop]
                                * grade_factor
                                * rng.uniform(0.85, 1.15),
                            ),
                            2,
                        )

                        writer.writerow({
                            "crop": crop,
                            "grade": grade,
                            "district": district,
                            "date": current_date.isoformat(),
                            "demand_kg": f"{demand_kg:.3f}",
                            "price_per_kg": f"{price_per_kg:.2f}",
                            "source": SOURCE,
                        })

                        row_count += 1

    print("Sample market data generated successfully.")
    print(f"Output file: {OUTPUT_FILE}")
    print(f"Start date: {start_date}")
    print(f"End date: {today}")
    print(f"Total records: {row_count}")
    print(f"Source: {SOURCE}")


if __name__ == "__main__":
    generate_sample_data()
