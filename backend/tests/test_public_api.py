from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_marketplace_endpoint_responds():
    response = client.get("/api/marketplace/businesses")
    assert response.status_code in (200, 401, 403, 422)


def test_public_business_unknown_slug():
    response = client.get("/api/public/nonexistent-serviceos-test")
    assert response.status_code == 404


def test_public_services_unknown_slug():
    response = client.get("/api/public/nonexistent-serviceos-test/services")
    assert response.status_code == 404


def test_public_availability_unknown_slug():
    response = client.get("/api/public/nonexistent-serviceos-test/availability")
    assert response.status_code in (404, 422)


def test_privacy_export_requires_authentication():
    response = client.get("/api/privacy/export")
    assert response.status_code in (401, 403)
