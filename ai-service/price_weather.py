
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field


router = APIRouter(prefix="/api/ai", tags=["Market Insights"])

COLOMBO_TZ = ZoneInfo("Asia/Colombo")

SAMPLE_CSV = Path(__file__).resolve().parent / "sample_market_data.csv"

MINIMUM_PRICE_RECORDS = 5


class MarketPriceRecord(BaseModel):
    crop: str
    grade: str
    district: str
    date: date
    price_per_kg: float = Field(ge=0, allow_inf_nan=False)
    source: str | None = None


class PriceInsightsRequest(BaseModel):
    crop: str
    grade: str
    district: str
    records: list[MarketPriceRecord] = Field(default_factory=list)
    reference_date: date | None = None


@router.post("/price-insights")
def price_insights(request: PriceInsightsRequest):

    is_sample_data = not request.records

    # Load supplied records or local synthetic CSV.
    if is_sample_data:

        if not SAMPLE_CSV.exists():
            raise HTTPException(
                status_code=503,
                detail="Sample market data file is unavailable."
            )

        df = pd.read_csv(SAMPLE_CSV)

    else:
        df = pd.DataFrame([
            record.model_dump()
            for record in request.records
        ])

    df["date"] = pd.to_datetime(
        df["date"], errors="raise"
    ).dt.date

    reference_date = request.reference_date
    if reference_date is None:
        # Keep the fixed historical demo dataset usable as time passes.
        if is_sample_data and not df.empty:
            reference_date = df["date"].max()
        else:
            reference_date = datetime.now(COLOMBO_TZ).date()
    start_date = reference_date - timedelta(days=13)

    # Filter matching crop, grade, district and dates.
    matching = df[
        (
            df["crop"].str.strip().str.casefold()
            == request.crop.strip().casefold()
        )
        & (
            df["grade"].str.strip().str.casefold()
            == request.grade.strip().casefold()
        )
        & (
            df["district"].str.strip().str.casefold()
            == request.district.strip().casefold()
        )
        & (df["date"] >= start_date)
        & (df["date"] <= reference_date)
    ]

    sample_count = len(matching)

    # Also label synthetic records supplied through the gateway.
    if sample_count > 0 and "source" in matching.columns:
        contains_synthetic = (
            matching["source"]
            .fillna("")
            .str.strip()
            .str.casefold()
            .eq("synthetic sample data")
            .any()
        )

        is_sample_data = is_sample_data or bool(
            contains_synthetic
        )

    response = {
        "crop": request.crop,
        "grade": request.grade,
        "district": request.district,
        "is_sample_data": is_sample_data,
        "suggested_min_lkr_per_kg": None,
        "suggested_max_lkr_per_kg": None,
        "median_lkr_per_kg": None,
        "sample_count": sample_count,
        "date_window": {
            "start_date": start_date.isoformat(),
            "end_date": reference_date.isoformat(),
        },
        "generated_at": datetime.now(
            COLOMBO_TZ
        ).isoformat(),
    }

    # Do not invent a price when history is insufficient.
    if sample_count < MINIMUM_PRICE_RECORDS:

        return {
            **response,
            "status": "insufficient_data",
            "explanation": (
                "At least 5 matching price records are required "
                "within the 14-day date window. "
                "No price recommendation is available."
            ),
        }

    prices = matching["price_per_kg"].astype(float)

    explanation = (
        "The suggested price range uses the 25th and 75th "
        "percentiles of matching prices within the 14-day "
        "date window. This is advisory only."
    )

    if is_sample_data:
        explanation += (
            " Results include synthetic sample data and "
            "do not represent verified real market prices."
        )

    return {
        **response,
        "status": "success",
        "suggested_min_lkr_per_kg": round(
            float(prices.quantile(0.25)), 2
        ),
        "suggested_max_lkr_per_kg": round(
            float(prices.quantile(0.75)), 2
        ),
        "median_lkr_per_kg": round(
            float(prices.median()), 2
        ),
        "explanation": explanation,
    }


# Local synthetic weather fixtures. These values are illustrative and are not live weather observations.
SAMPLE_WEATHER = {
    "Badulla": {
        "temperature_c": 23.5,
        "humidity_percent": 82,
        "condition": "Partly Cloudy",
        "rainfall_mm": 3.2,
    },
    "Nuwara Eliya": {
        "temperature_c": 16.8,
        "humidity_percent": 88,
        "condition": "Cloudy",
        "rainfall_mm": 5.4,
    },
    "Kandy": {
        "temperature_c": 25.4,
        "humidity_percent": 78,
        "condition": "Partly Cloudy",
        "rainfall_mm": 2.1,
    },
    "Colombo": {
        "temperature_c": 30.2,
        "humidity_percent": 76,
        "condition": "Sunny",
        "rainfall_mm": 0.0,
    },
    "Kurunegala": {
        "temperature_c": 29.6,
        "humidity_percent": 72,
        "condition": "Partly Cloudy",
        "rainfall_mm": 1.2,
    },
}

# Local synthetic weather fixtures.
# These are not real weather observations.

SAMPLE_WEATHER = {
    "Badulla": {
        "temperature_c": 23.5,
        "humidity_percent": 82,
        "condition": "Partly Cloudy",
        "rainfall_mm": 3.2,
    },
    "Nuwara Eliya": {
        "temperature_c": 16.8,
        "humidity_percent": 88,
        "condition": "Cloudy",
        "rainfall_mm": 5.4,
    },
    "Kandy": {
        "temperature_c": 25.4,
        "humidity_percent": 78,
        "condition": "Partly Cloudy",
        "rainfall_mm": 2.1,
    },
    "Colombo": {
        "temperature_c": 30.2,
        "humidity_percent": 76,
        "condition": "Sunny",
        "rainfall_mm": 0.0,
    },
    "Kurunegala": {
        "temperature_c": 29.6,
        "humidity_percent": 72,
        "condition": "Partly Cloudy",
        "rainfall_mm": 1.2,
    },
}

SAMPLE_OBSERVED_AT = datetime(
    2026, 12, 6, 9, 0, 0,
    tzinfo=COLOMBO_TZ,
).isoformat()


@router.get("/weather-context")
def weather_context(district: str):

    normalized_district = district.strip().casefold()

    matched_district = next(
        (
            name
            for name in SAMPLE_WEATHER
            if name.casefold() == normalized_district
        ),
        None,
    )

    if matched_district is None:
        raise HTTPException(
            status_code=400,
            detail=(
                "Unsupported district. Supported districts are: "
                "Badulla, Nuwara Eliya, Kandy, Colombo "
                "and Kurunegala."
            ),
        )

    weather = SAMPLE_WEATHER[matched_district]

    return {
        "status": "success",
        "is_sample": True,
        "observation_type": "Sample Weather Fixture",
        "used_in_demand_model": False,
        "source": "Local synthetic weather fixture",
        "location": matched_district,
        "observed_at": SAMPLE_OBSERVED_AT,
        "temperature_c": weather["temperature_c"],
        "humidity_percent": weather["humidity_percent"],
        "condition": weather["condition"],
        "rainfall_mm": weather["rainfall_mm"],
        "explanation": (
            "This is illustrative sample weather data, "
            "not a live weather observation or forecast. "
            "It is provided for informational purposes only "
            "and is not used in demand predictions."
        ),
    }
