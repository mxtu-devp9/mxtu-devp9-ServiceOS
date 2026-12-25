from datetime import date, datetime

from app.main import app, employee_schedule_allows
from fastapi.testclient import TestClient


def test_health_endpoint():
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json().get("status") == "ok"


def test_employee_schedule_allows_inside_working_hours():
    employee = {
        "status": "Active",
        "working_days": "Monday,Tuesday,Wednesday,Thursday,Friday",
        "start_time": "09:00",
        "end_time": "18:00",
    }
    start = datetime(2026, 12, 28, 10, 0)
    end = datetime(2026, 12, 28, 10, 30)
    assert employee_schedule_allows(employee, date(2026, 12, 28), start, end)


def test_employee_schedule_rejects_break_and_leave():
    employee = {
        "status": "Active",
        "working_days": "Monday,Tuesday,Wednesday,Thursday,Friday",
        "start_time": "09:00",
        "end_time": "18:00",
        "break_start": "13:00",
        "break_end": "14:00",
        "leave_dates": "2026-12-28",
    }
    break_start = datetime(2026, 12, 30, 13, 15)
    break_end = datetime(2026, 12, 30, 13, 45)
    leave_start = datetime(2026, 12, 28, 10, 0)
    leave_end = datetime(2026, 12, 28, 10, 30)
    assert not employee_schedule_allows(employee, date(2026, 12, 30), break_start, break_end)
    assert not employee_schedule_allows(employee, date(2026, 12, 28), leave_start, leave_end)
