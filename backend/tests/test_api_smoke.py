from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_openapi_schema_loads():
    response = client.get("/openapi.json")
    assert response.status_code == 200
    assert "/api/auth/login" in response.json()["paths"]


def test_cors_allows_local_frontend():
    response = client.options(
        "/api/auth/login",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_invalid_login_is_rejected():
    response = client.post(
        "/api/auth/login",
        json={
            "email": "invalid-test-account@example.com",
            "password": "DefinitelyWrongPassword123!",
        },
    )
    assert response.status_code == 401


def test_health_endpoint_response():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
