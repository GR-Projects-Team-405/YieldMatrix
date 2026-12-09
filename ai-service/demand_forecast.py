from datetime import date, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field
from sklearn.linear_model import Ridge


router = APIRouter(prefix="/api/ai", tags=["Demand Forecast"])
COLOMBO = ZoneInfo("Asia/Colombo")
HOLDOUT_DAYS = 14
MIN_HISTORY_DAYS = 56
HORIZON_DAYS = 7
MODEL_VERSION = "weekday-ridge-v1"
MAX_DEMAND_KG = 999_999_999.999


class DailyDemand(BaseModel):
    date: date
    demand_kg: float = Field(ge=0, le=MAX_DEMAND_KG, allow_inf_nan=False)


class DemandSeries(BaseModel):
    crop_id: UUID
    district: str = Field(min_length=1, max_length=100)
    observations: list[DailyDemand] = Field(max_length=84)


class ForecastRequest(BaseModel):
    groups: list[DemandSeries] = Field(max_length=250)


def features(days, origin):
    return np.array([
        [(day - origin).days / 7, *[float(day.weekday() == i) for i in range(7)]]
        for day in days
    ])


def weekday_baseline(training_days, training_values, target_days):
    weekdays = np.array([day.weekday() for day in training_days])
    return np.array([training_values[weekdays == day.weekday()].mean() for day in target_days])


def fit_forecast(group, today):
    result = {"crop_id": group.crop_id, "district": group.district, "model_version": MODEL_VERSION}
    observations = sorted(group.observations, key=lambda row: row.date)
    if len(observations) < 2:
        return {**result, "status": "insufficient_data", "explanation": "At least 56 consecutive daily demand observations are needed."}

    days = [row.date for row in observations]
    latest = days[-1]
    # Use the contiguous tail so missing days are never interpreted as zero demand.
    start = len(days) - 1
    while start > 0 and days[start] - days[start - 1] == timedelta(days=1):
        start -= 1
    tail = observations[start:]
    split = -HOLDOUT_DAYS if len(tail) >= MIN_HISTORY_DAYS else -1
    if len(tail) < 2:
        tail = observations[-2:]
    days = [row.date for row in tail]
    result.update(input_from=days[0], input_until=latest, training_from=days[0],
                  training_until=days[split - 1], evaluation_from=days[split],
                  evaluation_until=latest, series=[], method="none")

    if latest > today or len(tail) < MIN_HISTORY_DAYS:
        return {**result, "status": "insufficient_data", "explanation": "At least 56 consecutive daily demand observations through today are needed."}
    if (today - latest).days > 7:
        return {**result, "status": "stale", "explanation": "The latest demand observation is more than seven days old."}

    values = np.array([row.demand_kg for row in tail])
    training_days, evaluation_days = days[:split], days[split:]
    training_values, actuals = values[:split], values[split:]
    model = Ridge(alpha=1.0).fit(features(training_days, days[0]), training_values)
    model_predictions = np.clip(model.predict(features(evaluation_days, days[0])), 0, MAX_DEMAND_KG)
    baseline_predictions = weekday_baseline(training_days, training_values, evaluation_days)
    model_mae = float(np.mean(np.abs(actuals - model_predictions)))
    baseline_mae = float(np.mean(np.abs(actuals - baseline_predictions)))
    use_model = model_mae < baseline_mae

    future = [today + timedelta(days=offset) for offset in range(1, HORIZON_DAYS + 1)]
    baseline = weekday_baseline(days, values, future)
    published = baseline
    if use_model:
        model.fit(features(days, days[0]), values)
        published = np.clip(model.predict(features(future, days[0])), 0, MAX_DEMAND_KG)

    return {
        **result,
        "status": "available",
        "method": "weekday_ridge" if use_model else "weekday_baseline",
        "model_mae_kg": round(model_mae, 3),
        "baseline_mae_kg": round(baseline_mae, 3),
        "series": [
            {"date": day, "predicted_kg": round(float(prediction), 3), "baseline_kg": round(float(base), 3)}
            for day, prediction, base in zip(future, published, baseline)
        ],
        "explanation": (
            "Ridge regression beat the weekday baseline on the final 14 observed days."
            if use_model else "The weekday baseline matched or beat Ridge regression on the final 14 observed days."
        ),
    }


@router.post("/demand-forecast")
def demand_forecast(request: ForecastRequest):
    today = datetime.now(COLOMBO).date()
    return {"runs": [fit_forecast(group, today) for group in request.groups]}
