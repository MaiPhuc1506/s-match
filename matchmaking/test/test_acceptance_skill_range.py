import pytest
from fastapi.testclient import TestClient
from app.main import app


@pytest.mark.parametrize("minimum,maximum,value,eligible", [
    (5, 5, 4.999, False),
    (5, 5, 5, True),
    (1, 3, 3.1, False),
    (3, 4, 3.75, True),
    (5, 5, 0, False),
    (1, 5, 0, True),
])
def test_active_route_enforces_exact_numeric_skill_range(minimum, maximum, value, eligible):
    axes = ("smash", "defense", "net_play", "stamina", "footwork", "serve")
    location = {"latitude": 16.0611, "longitude": 108.2272}
    host = {"user_id": "host", "skill": {**dict.fromkeys(axes, 3.75),
            "preferred_min": minimum, "preferred_max": maximum}, "location": location}
    candidate = {"user_id": "candidate", "skill": dict.fromkeys(axes, value), "location": location}
    response = TestClient(app).post("/api/v1/match", json={"current_user": host, "candidates": [candidate]})
    assert response.status_code == 200
    assert len(response.json()["matched_users"]) == int(eligible)
