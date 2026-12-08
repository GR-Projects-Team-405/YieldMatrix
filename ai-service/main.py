"""YieldMatrix local AI service.

Run: python -m uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from price_weather import router as price_weather_router
from demand_forecast import router as demand_forecast_router


app = FastAPI(title="YieldMatrix AI Service")


# Allow local frontend requests.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register Price Insights and Sample Weather endpoints.
app.include_router(price_weather_router)
app.include_router(demand_forecast_router)


# Existing health endpoint.
@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "yieldmatrix-ai",
        "implementation": "Demand forecasts, price insights and sample weather",
    }
