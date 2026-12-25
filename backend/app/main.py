import hashlib
import secrets
from fastapi import Body
import json
import logging
import os
import re
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.request import Request as URLRequest, urlopen
from datetime import date as Date, datetime, time as Time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Request, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .config import settings, validate_production_settings
from .database import Base, engine, get_db
from .models import Organization, User, Resource, BusinessProfile
from .schemas import (
    RegisterIn,
    LoginIn,
    ResourceIn,
    PublicBookingIn,
    BusinessProfileIn,
)
from .security import hash_password, verify_password, create_access_token
from .deps import current_user


validate_production_settings()
Base.metadata.create_all(bind=engine)

# Safely add the slug column to existing databases.
# Existing organizations and resources are preserved.
with engine.begin() as connection:
    connection.execute(
        text("ALTER TABLE organizations ADD COLUMN IF NOT EXISTS slug VARCHAR(200)")
    )

    organizations = connection.execute(
        text("SELECT id, name FROM organizations ORDER BY id")
    ).mappings().all()

    used_slugs = set()

    for organization in organizations:
        existing_slug = connection.execute(
            text("SELECT slug FROM organizations WHERE id = :id"),
            {"id": organization["id"]},
        ).scalar_one_or_none()

        if existing_slug and existing_slug not in used_slugs:
            slug = existing_slug
        else:
            base_slug = re.sub(
                r"-+",
                "-",
                re.sub(
                    r"[^a-z0-9]+",
                    "-",
                    unicodedata.normalize("NFKD", organization["name"])
                    .encode("ascii", "ignore")
                    .decode("ascii")
                    .lower(),
                ),
            ).strip("-") or "business"

            slug = base_slug
            if slug in used_slugs:
                slug = f"{base_slug}-{organization['id']}"

            connection.execute(
                text("UPDATE organizations SET slug = :slug WHERE id = :id"),
                {"slug": slug, "id": organization["id"]},
            )

        used_slugs.add(slug)

    connection.execute(
        text("ALTER TABLE organizations ALTER COLUMN slug SET NOT NULL")
    )
    connection.execute(
        text(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_organizations_slug "
            "ON organizations (slug)"
        )
    )


app = FastAPI(
    title="ServiceOS API",
    version="1.0.0",
    description="Multi-tenant service business API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


KINDS = {
    "customers",
    "appointments",
    "jobs",
    "employees",
    "invoices",
    "payments",
    "services",
    "notifications",
}


def add_notification(
    db: Session,
    organization_id: int,
    title: str,
    message: str,
    notification_type: str,
    related_id: int | None = None,
):
    """Store a notification in the same organization's resources."""
    db.add(
        Resource(
            organization_id=organization_id,
            kind="notifications",
            data={
                "title": title,
                "message": message,
                "type": notification_type,
                "status": "Unread",
                "related_id": related_id,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    )




def send_booking_confirmation_email(
    recipient: str,
    customer_name: str,
    business_name: str,
    service_name: str,
    booking_date: str,
    booking_time: str,
    duration_minutes: int,
    price: float,
) -> bool:
    """Send a booking-request confirmation through Resend.

    Email delivery is best-effort: a provider failure must not undo a saved booking.
    """
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("EMAIL_FROM", "onboarding@resend.dev").strip()
    if not api_key or not recipient:
        return False

    safe = lambda value: (str(value).replace("&", "&amp;")
                          .replace("<", "&lt;").replace(">", "&gt;")
                          .replace('"', "&quot;").replace("'", "&#x27;"))
    html = (
        f"<h2>Booking request received</h2>"
        f"<p>Hi {safe(customer_name)},</p>"
        f"<p>We have received your booking request with <strong>{safe(business_name)}</strong>.</p>"
        f"<ul><li><strong>Service:</strong> {safe(service_name)}</li>"
        f"<li><strong>Date:</strong> {safe(booking_date)}</li>"
        f"<li><strong>Time:</strong> {safe(booking_time)}</li>"
        f"<li><strong>Duration:</strong> {int(duration_minutes)} minutes</li>"
        f"<li><strong>Price:</strong> €{price:.2f}</li></ul>"
        f"<p>Your request is currently <strong>Requested</strong>. The business will confirm it.</p>"
    )
    body = {
        "from": sender,
        "to": [recipient],
        "subject": f"Booking request received - {business_name}",
        "html": html,
    }
    request = Request(
        "https://api.resend.com/emails",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            # Resend's edge protection rejects urllib's default User-Agent (403 / 1010).
            "User-Agent": "ServiceOS/1.0 (booking-email)",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=10) as response:
            return 200 <= response.status < 300
    except HTTPError as exc:
        # Resend's response body contains the exact rejection reason.
        try:
            error_body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            error_body = "<could not read provider response>"
        logging.warning(
            "Resend booking email failed: HTTP %s; response: %s",
            exc.code,
            error_body[:2000],
        )
        return False
    except (URLError, TimeoutError, OSError) as exc:
        logging.warning("Resend booking email network error: %s", exc)
        return False


def make_slug(name: str, db: Session) -> str:
    base_slug = re.sub(
        r"-+",
        "-",
        re.sub(
            r"[^a-z0-9]+",
            "-",
            unicodedata.normalize("NFKD", name)
            .encode("ascii", "ignore")
            .decode("ascii")
            .lower(),
        ),
    ).strip("-") or "business"

    slug = base_slug
    counter = 2

    while db.scalar(select(Organization).where(Organization.slug == slug)):
        slug = f"{base_slug}-{counter}"
        counter += 1

    return slug


def user_payload(user: User):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "organization_id": user.organization_id,
        "organization_name": user.organization.name,
    }


@app.get("/health")
def health():
    return {"status": "ok", "service": "serviceos-api"}


# -------------------------
# Authentication
# -------------------------

@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    email = payload.email.lower()

    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists",
        )

    organization = Organization(
        name=payload.organization_name.strip(),
        slug=make_slug(payload.organization_name.strip(), db),
    )
    db.add(organization)
    db.flush()

    user = User(
        organization_id=organization.id,
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": user_payload(user),
    }


@app.post("/api/auth/login")
def login(payload: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Email or password is incorrect",
        )

    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": user_payload(user),
    }


@app.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return user_payload(user)

# -------------------------
# Marketplace APIs
# -------------------------

@app.get("/api/marketplace/businesses")
def marketplace_businesses(db: Session = Depends(get_db)):
    profiles = db.scalars(
        select(BusinessProfile)
        .where(BusinessProfile.is_published == True)
        .order_by(BusinessProfile.created_at.desc())
    ).all()

    return [
        {
            "id": profile.id,
            "organization_id": profile.organization_id,
            "slug": profile.organization.slug,
            "display_name": profile.display_name,
            "tagline": profile.tagline,
            "description": profile.description,
            "category": profile.category,
            "city": profile.city,
            "service_area": profile.service_area,
            "logo_url": profile.logo_url,
            "cover_image_url": profile.cover_image_url,
        }
        for profile in profiles
    ]


@app.get("/api/marketplace/businesses/{slug}")
def marketplace_business_detail(
    slug: str,
    db: Session = Depends(get_db),
):
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )

    if not organization or not organization.business_profile:
        raise HTTPException(status_code=404, detail="Business not found")

    profile = organization.business_profile

    if not profile.is_published:
        raise HTTPException(status_code=404, detail="Business not found")

    rows = db.scalars(
        select(Resource).where(
            Resource.organization_id == organization.id,
            Resource.kind == "services",
        )
    ).all()

    services = []
    for row in rows:
        data = row.data or {}
        if str(data.get("status", "Active")).lower() != "active":
            continue

        services.append({
            "id": row.id,
            "name": data.get("name", "Service"),
            "description": data.get("description", ""),
            "duration_minutes": data.get("duration_minutes", 60),
            "price": data.get("price", 0),
        })

    return {
        "slug": organization.slug,
        "display_name": profile.display_name,
        "tagline": profile.tagline,
        "description": profile.description,
        "category": profile.category,
        "city": profile.city,
        "service_area": profile.service_area,
        "phone": profile.phone,
        "logo_url": profile.logo_url,
        "cover_image_url": profile.cover_image_url,
        "services": services,
    }


@app.get("/api/business/profile")
def get_business_profile(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    profile = db.scalar(
        select(BusinessProfile).where(
            BusinessProfile.organization_id == user.organization_id
        )
    )

    if not profile:
        return None

    return {
        "display_name": profile.display_name,
        "tagline": profile.tagline,
        "description": profile.description,
        "category": profile.category,
        "city": profile.city,
        "service_area": profile.service_area,
        "phone": profile.phone,
        "logo_url": profile.logo_url,
        "cover_image_url": profile.cover_image_url,
        "is_published": profile.is_published,
    }


@app.put("/api/business/profile")
def save_business_profile(
    payload: BusinessProfileIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    profile = db.scalar(
        select(BusinessProfile).where(
            BusinessProfile.organization_id == user.organization_id
        )
    )

    if not profile:
        profile = BusinessProfile(
            organization_id=user.organization_id,
            **payload.model_dump(),
        )
        db.add(profile)
    else:
        for key, value in payload.model_dump().items():
            setattr(profile, key, value)

    db.commit()
    db.refresh(profile)

    return {
        "message": "Business profile saved",
        "is_published": profile.is_published,
    }
    
# -------------------------
# Public booking portal
# -------------------------

@app.get("/api/public/{slug}")
def get_public_business(slug: str, db: Session = Depends(get_db)):
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )

    if not organization:
        raise HTTPException(status_code=404, detail="Business not found")

    return {
        "name": organization.name,
        "slug": organization.slug,
    }


@app.get("/api/public/{slug}/services")
def get_public_services(slug: str, db: Session = Depends(get_db)):
    """Return only active services for a public booking page."""
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )
    if not organization:
        raise HTTPException(status_code=404, detail="Business not found")

    rows = db.scalars(
        select(Resource)
        .where(
            Resource.organization_id == organization.id,
            Resource.kind == "services",
        )
        .order_by(Resource.created_at.desc())
    ).all()

    services = []
    for row in rows:
        data = row.data or {}
        if str(data.get("status", "Active")).strip().lower() != "active":
            continue
        try:
            duration = int(data.get("duration_minutes", 60))
            price = float(data.get("price", 0))
        except (TypeError, ValueError):
            continue
        if duration < 1 or price < 0:
            continue
        services.append({
            "id": row.id,
            "name": str(data.get("name", "Service")),
            "description": str(data.get("description", "")),
            "duration_minutes": duration,
            "price": price,
        })
    return services



@app.get("/api/public/{slug}/availability")
def get_public_availability(
    slug: str,
    date: str,
    service_id: int,
    db: Session = Depends(get_db),
):
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )
    if not organization:
        raise HTTPException(status_code=404, detail="Business not found")

    try:
        selected_date = Date.fromisoformat(date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid date")

    service = db.scalar(
        select(Resource).where(
            Resource.id == service_id,
            Resource.organization_id == organization.id,
            Resource.kind == "services",
        )
    )
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")

    try:
        duration = int((service.data or {}).get("duration_minutes", 60))
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Invalid service duration")
    if duration < 1:
        raise HTTPException(status_code=422, detail="Invalid service duration")

    employees = db.scalars(
        select(Resource).where(
            Resource.organization_id == organization.id,
            Resource.kind == "employees",
        )
    ).all()
    appointments = db.scalars(
        select(Resource).where(
            Resource.organization_id == organization.id,
            Resource.kind == "appointments",
        )
    ).all()

    now_local = datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None)
    slots = set()

    # Keep the no-employee fallback, but apply the same schedule rules
    # whenever employees have been configured.
    schedule_sources = employees if employees else [None]

    for employee in schedule_sources:
        employee_data = (employee.data or {}) if employee else {}

        if employee is not None:
            employee_status = str(
                employee_data.get("status", "Active")
            ).strip().lower()
            if employee_status not in {"active", ""}:
                continue

            if selected_date.isoformat() in employee_leave_dates(employee_data):
                continue

            if selected_date.strftime("%A").lower() not in employee_working_days(employee_data):
                continue

        try:
            start_time = Time.fromisoformat(
                str(employee_data.get("start_time") or "09:00")
            )
            end_time = Time.fromisoformat(
                str(employee_data.get("end_time") or "17:00")
            )
        except ValueError:
            continue

        if start_time >= end_time:
            continue

        current = datetime.combine(selected_date, start_time)
        finish = datetime.combine(selected_date, end_time)

        while current + timedelta(minutes=duration) <= finish:
            slot_end = current + timedelta(minutes=duration)

            if current <= now_local:
                current += timedelta(minutes=30)
                continue

            if employee is not None and not employee_schedule_allows(
                employee_data, selected_date, current, slot_end
            ):
                current += timedelta(minutes=30)
                continue

            available = True

            for appointment in appointments:
                item = appointment.data or {}

                if item.get("date") != date:
                    continue

                if str(item.get("status", "")).strip().lower() in {
                    "cancelled", "completed", "refunded", "no-show"
                }:
                    continue

                existing_employee_id = item.get("employee_id")

                if employee is not None and existing_employee_id not in (
                    None, employee.id
                ):
                    continue

                try:
                    existing_start = datetime.combine(
                        selected_date,
                        Time.fromisoformat(str(item["time"])),
                    )
                    existing_duration = max(
                        1, int(item.get("duration_minutes", 60))
                    )
                except (KeyError, TypeError, ValueError):
                    continue

                existing_end = existing_start + timedelta(
                    minutes=existing_duration
                )

                if time_ranges_overlap(
                    current, slot_end, existing_start, existing_end
                ):
                    available = False
                    break

            if available:
                slots.add(current.strftime("%H:%M"))

            current += timedelta(minutes=30)

    return {"date": date, "slots": sorted(slots)}





@app.post("/api/public/{slug}/bookings", status_code=status.HTTP_201_CREATED)
def create_public_booking(
    slug: str,
    payload: PublicBookingIn,
    db: Session = Depends(get_db),
):
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )
    if not organization:
        raise HTTPException(status_code=404, detail="Business not found")

    service = db.scalar(
        select(Resource).where(
            Resource.id == payload.service_id,
            Resource.organization_id == organization.id,
            Resource.kind == "services",
        )
    )
    if not service:
        raise HTTPException(status_code=404, detail="Selected service not found")

    service_data = service.data or {}
    if str(service_data.get("status", "Active")).strip().lower() != "active":
        raise HTTPException(status_code=422, detail="This service is not available")

    try:
        duration = int(service_data.get("duration_minutes", 60))
        price = float(service_data.get("price", 0))
        booking_date = Date.fromisoformat(payload.date)
        booking_time = Time.fromisoformat(payload.time)
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Invalid booking details")

    if duration < 1 or price < 0:
        raise HTTPException(status_code=422, detail="Invalid service configuration")

    requested_start = datetime.combine(booking_date, booking_time)
    requested_end = requested_start + timedelta(minutes=duration)

    now_local = datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None)
    if requested_start <= now_local:
        raise HTTPException(
            status_code=422,
            detail="Please select a future date and time",
        )

    # Find employees who work on this weekday.
    employees = db.scalars(
        select(Resource)
        .where(
            Resource.organization_id == organization.id,
            Resource.kind == "employees",
        )
        .order_by(Resource.id.asc())
    ).all()

    if not employees:
        raise HTTPException(
            status_code=409,
            detail="No employees are available for booking.",
        )

    weekday = booking_date.strftime("%A").lower()

    # Load existing appointments for the requested date.
    appointments = db.scalars(
        select(Resource).where(
            Resource.organization_id == organization.id,
            Resource.kind == "appointments",
        )
    ).all()

    blocking_statuses = {
        "requested",
        "scheduled",
        "confirmed",
        "in progress",
    }

    assigned_employee = None

    for employee in employees:
        employee_data = employee.data or {}

        if str(employee_data.get("status", "Active")).strip().lower() not in {
            "active",
            "",
        }:
            continue

        if not employee_schedule_allows(
            employee_data,
            booking_date,
            requested_start,
            requested_end,
        ):
            continue

        employee_is_available = True

        for appointment in appointments:
            item = appointment.data or {}

            if item.get("date") != payload.date:
                continue

            appointment_status = str(
                item.get("status", "")
            ).strip().lower()

            if appointment_status not in blocking_statuses:
                continue

            # An old unassigned appointment blocks all employees.
            appointment_employee_id = item.get("employee_id")

            if appointment_employee_id not in (None, employee.id):
                continue

            try:
                existing_start = datetime.combine(
                    Date.fromisoformat(item["date"]),
                    Time.fromisoformat(item["time"]),
                )
                existing_duration = max(
                    1,
                    int(item.get("duration_minutes", 60)),
                )
            except (KeyError, TypeError, ValueError):
                continue

            existing_end = existing_start + timedelta(
                minutes=existing_duration
            )

            if (
                requested_start < existing_end
                and existing_start < requested_end
            ):
                employee_is_available = False
                break

        if employee_is_available:
            assigned_employee = employee
            break

    if not assigned_employee:
        raise HTTPException(
            status_code=409,
            detail="No employee is available at this time. Please choose another slot.",
        )

    # Find or create the customer.
    phone = payload.phone.strip()

    customer = db.scalar(
        select(Resource).where(
            Resource.organization_id == organization.id,
            Resource.kind == "customers",
            Resource.data["phone"].as_string() == phone,
        )
    )

    if not customer:
        customer = Resource(
            organization_id=organization.id,
            kind="customers",
            data={
                "name": payload.customer_name.strip(),
                "phone": phone,
                "email": str(payload.email).lower() if payload.email else "",
            },
        )
        db.add(customer)
        db.flush()
    else:
        customer.data = {
            **(customer.data or {}),
            "name": payload.customer_name.strip(),
            "email": (
                str(payload.email).lower()
                if payload.email
                else (customer.data or {}).get("email", "")
            ),
        }

    service_name = str(service_data.get("name", "Service"))
    employee_name = str(
        (assigned_employee.data or {}).get("name", "Employee")
    )

    manage_token = secrets.token_urlsafe(32)
    manage_token_hash = hashlib.sha256(
        manage_token.encode("utf-8")
    ).hexdigest()

    appointment_data = {
        "title": service_name,
        "customer_id": customer.id,
        "customer": payload.customer_name.strip(),
        "employee_id": assigned_employee.id,
        "employee": employee_name,
        "service_id": service.id,
        "service": service_name,
        "description": payload.notes.strip(),
        "date": payload.date,
        "time": payload.time,
        "duration_minutes": duration,
        "price": price,
        "status": "Requested",
        "source": "public_booking",
        "manage_token_hash": manage_token_hash,
    }

    appointment = Resource(
        organization_id=organization.id,
        kind="appointments",
        data=appointment_data,
    )
    db.add(appointment)
    db.flush()

    add_notification(
        db=db,
        organization_id=organization.id,
        title="New booking received",
        message=(
            f"{payload.customer_name.strip()} requested {service_name} "
            f"for {payload.date} at {payload.time}. "
            f"Assigned to {employee_name}."
        ),
        notification_type="Booking",
        related_id=appointment.id,
    )

    db.commit()
    db.refresh(appointment)

    customer_email = (
        str(payload.email).strip().lower() if payload.email else ""
    )

    email_sent = send_booking_confirmation_email(
        recipient=customer_email,
        customer_name=payload.customer_name.strip(),
        business_name=organization.name,
        service_name=service_name,
        booking_date=payload.date,
        booking_time=payload.time,
        duration_minutes=duration,
        price=price,
    ) if customer_email else False

    return {
        "message": "Booking request submitted successfully",
        "booking_id": appointment.id,
        "status": "Requested",
        "service": service_name,
        "employee_id": assigned_employee.id,
        "employee": employee_name,
        "price": price,
        "duration_minutes": duration,
        "email_sent": email_sent,
        "manage_token": manage_token,
    }




# ==========================================
# PUBLIC BOOKING MANAGEMENT
# ==========================================

@app.post("/api/public/{slug}/bookings/{booking_id}/manage")
def manage_public_booking(
    slug: str,
    booking_id: int,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
):
    organization = db.scalar(
        select(Organization).where(Organization.slug == slug)
    )
    if not organization:
        raise HTTPException(status_code=404, detail="Business not found")

    token = str(payload.get("manage_token", "")).strip()
    if not token:
        raise HTTPException(status_code=401, detail="Management token required")

    supplied_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

    appointment = db.scalar(
        select(Resource).where(
            Resource.id == booking_id,
            Resource.organization_id == organization.id,
            Resource.kind == "appointments",
        )
    )
    if not appointment:
        raise HTTPException(status_code=404, detail="Booking not found")

    data = appointment.data or {}
    stored_hash = str(data.get("manage_token_hash", ""))

    if not stored_hash or not secrets.compare_digest(stored_hash, supplied_hash):
        raise HTTPException(status_code=403, detail="Invalid management token")

    action = str(payload.get("action", "")).strip().lower()
    current_status = str(data.get("status", "")).strip().lower()

    if action == "view":
        return {
            "booking_id": appointment.id,
            "customer": data.get("customer", ""),
            "service": data.get("service", ""),
            "employee": data.get("employee", ""),
            "date": data.get("date", ""),
            "time": data.get("time", ""),
            "duration_minutes": data.get("duration_minutes", 60),
            "price": data.get("price", 0),
            "status": data.get("status", ""),
        }

    if current_status in {"cancelled", "completed", "no-show", "refunded"}:
        raise HTTPException(
            status_code=409,
            detail="This booking can no longer be changed.",
        )

    if action == "cancel":
        data["status"] = "Cancelled"
        appointment.data = data
        add_notification(
            db=db,
            organization_id=organization.id,
            title="Booking cancelled",
            message=f"Booking #{appointment.id} was cancelled by the customer.",
            notification_type="Booking",
            related_id=appointment.id,
        )
        db.commit()
        return {
            "message": "Booking cancelled successfully",
            "booking_id": appointment.id,
            "status": "Cancelled",
        }

    if action == "reschedule":
        new_date = str(payload.get("date", "")).strip()
        new_time = str(payload.get("time", "")).strip()

        try:
            booking_date = Date.fromisoformat(new_date)
            booking_time = Time.fromisoformat(new_time)
            duration = max(1, int(data.get("duration_minutes", 60)))
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="Invalid date or time")

        requested_start = datetime.combine(booking_date, booking_time)
        requested_end = requested_start + timedelta(minutes=duration)
        now_local = datetime.now(ZoneInfo("Europe/Berlin")).replace(tzinfo=None)

        if requested_start <= now_local:
            raise HTTPException(
                status_code=422,
                detail="Please select a future date and time",
            )

        employee_id = data.get("employee_id")
        if not employee_id:
            raise HTTPException(
                status_code=409,
                detail="This booking has no assigned employee.",
            )

        employee = db.scalar(
            select(Resource).where(
                Resource.id == employee_id,
                Resource.organization_id == organization.id,
                Resource.kind == "employees",
            )
        )
        if not employee:
            raise HTTPException(status_code=409, detail="Assigned employee not found")

        employee_data = employee.data or {}

        if not employee_schedule_allows(
            employee_data,
            booking_date,
            requested_start,
            requested_end,
        ):
            raise HTTPException(
                status_code=409,
                detail=(
                    "Selected date or time is unavailable because of "
                    "working hours, break time, or employee leave."
                ),
            )

        appointments = db.scalars(
            select(Resource).where(
                Resource.organization_id == organization.id,
                Resource.kind == "appointments",
                Resource.id != appointment.id,
            )
        ).all()

        blocking_statuses = {"requested", "scheduled", "confirmed", "in progress"}

        for row in appointments:
            item = row.data or {}
            if item.get("date") != new_date:
                continue
            if str(item.get("status", "")).strip().lower() not in blocking_statuses:
                continue
            if item.get("employee_id") != employee_id:
                continue

            try:
                existing_start = datetime.combine(
                    Date.fromisoformat(item["date"]),
                    Time.fromisoformat(item["time"]),
                )
                existing_duration = max(1, int(item.get("duration_minutes", 60)))
            except (KeyError, TypeError, ValueError):
                continue

            existing_end = existing_start + timedelta(minutes=existing_duration)
            if requested_start < existing_end and existing_start < requested_end:
                raise HTTPException(
                    status_code=409,
                    detail="Employee is already booked at this time.",
                )

        data["date"] = new_date
        data["time"] = new_time
        appointment.data = data

        add_notification(
            db=db,
            organization_id=organization.id,
            title="Booking rescheduled",
            message=f"Booking #{appointment.id} moved to {new_date} at {new_time}.",
            notification_type="Booking",
            related_id=appointment.id,
        )
        db.commit()

        return {
            "message": "Booking rescheduled successfully",
            "booking_id": appointment.id,
            "date": new_date,
            "time": new_time,
            "status": data.get("status"),
        }

    raise HTTPException(
        status_code=422,
        detail="Action must be view, reschedule or cancel.",
    )


# ==========================================
# GENERIC RESOURCE CRUD API
# ==========================================

def resource_payload(row: Resource):
    safe_data = {
        key: value
        for key, value in (row.data or {}).items()
        if key != "manage_token_hash"
    }
    return {
        "id": row.id,
        **safe_data,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


@app.get("/api/{kind}")
def list_resources(
    kind: str,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if kind not in KINDS:
        raise HTTPException(
            status_code=404,
            detail="Unknown resource type",
        )

    rows = db.scalars(
        select(Resource)
        .where(
            Resource.organization_id == user.organization_id,
            Resource.kind == kind,
        )
        .order_by(Resource.created_at.desc())
    ).all()

    return [resource_payload(row) for row in rows]



@app.post("/api/{kind}", status_code=status.HTTP_201_CREATED)
def create_resource(
    kind: str,
    payload: ResourceIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if kind not in KINDS:
        raise HTTPException(
            status_code=404,
            detail="Unknown resource type",
        )

    data = dict(payload.data)

    # Automatically assign the current Berlin date.
    today = datetime.now(ZoneInfo("Europe/Berlin")).date().isoformat()

    if kind == "payments":
        data["payment_date"] = today

    elif kind == "invoices":
        data["invoice_date"] = today

    row = Resource(
        organization_id=user.organization_id,
        kind=kind,
        data=data,
    )

    db.add(row)
    db.commit()
    db.refresh(row)

    return resource_payload(row)




@app.put("/api/{kind}/{resource_id}")
def update_resource(
    kind: str,
    resource_id: int,
    payload: ResourceIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if kind not in KINDS:
        raise HTTPException(
            status_code=404,
            detail="Unknown resource type",
        )

    row = db.scalar(
        select(Resource).where(
            Resource.id == resource_id,
            Resource.organization_id == user.organization_id,
            Resource.kind == kind,
        )
    )

    if not row:
        raise HTTPException(
            status_code=404,
            detail="Record not found",
        )

    updated_data = dict(payload.data)
    existing_data = row.data or {}

    # Preserve the booking management token.
    if kind == "appointments":
        existing_hash = existing_data.get("manage_token_hash")

        if existing_hash and "manage_token_hash" not in updated_data:
            updated_data["manage_token_hash"] = existing_hash

    # Preserve the original payment date when editing.
    if kind == "payments":
        existing_payment_date = existing_data.get("payment_date")

        if existing_payment_date:
            updated_data["payment_date"] = existing_payment_date

    # Preserve the original invoice date when editing.
    if kind == "invoices":
        existing_invoice_date = existing_data.get("invoice_date")

        if existing_invoice_date:
            updated_data["invoice_date"] = existing_invoice_date

    row.data = updated_data

    db.commit()
    db.refresh(row)

    return resource_payload(row)


DEFAULT_WORKING_DAYS = [
    "monday", "tuesday", "wednesday",
    "thursday", "friday", "saturday",
]


def employee_working_days(data: dict) -> list[str]:
    raw_days = data.get("working_days") or DEFAULT_WORKING_DAYS

    if isinstance(raw_days, str):
        return [
            day.strip().lower()
            for day in raw_days.split(",")
            if day.strip()
        ]

    if isinstance(raw_days, list):
        return [str(day).strip().lower() for day in raw_days]

    return []


def employee_leave_dates(data: dict) -> set[str]:
    raw_dates = data.get("leave_dates", [])

    if isinstance(raw_dates, str):
        values = raw_dates.split(",")
    elif isinstance(raw_dates, list):
        values = raw_dates
    else:
        values = []

    result = set()

    for value in values:
        value = str(value).strip()
        if not value:
            continue

        try:
            result.add(Date.fromisoformat(value).isoformat())
        except ValueError:
            continue

    return result


def time_ranges_overlap(
    start_a: datetime,
    end_a: datetime,
    start_b: datetime,
    end_b: datetime,
) -> bool:
    return start_a < end_b and start_b < end_a


def employee_schedule_allows(
    employee_data: dict,
    booking_date: Date,
    start: datetime,
    end: datetime,
) -> bool:
    employee_status = str(
        employee_data.get("status", "Active")
    ).strip().lower()
    if employee_status not in {"active", ""}:
        return False

    weekday = booking_date.strftime("%A").lower()

    if weekday not in employee_working_days(employee_data):
        return False

    if booking_date.isoformat() in employee_leave_dates(employee_data):
        return False

    try:
        work_start = Time.fromisoformat(
            str(employee_data.get("start_time") or "09:00")
        )
        work_end = Time.fromisoformat(
            str(employee_data.get("end_time") or "17:00")
        )
    except ValueError:
        return False

    if work_start >= work_end:
        return False

    if start.time() < work_start or end.time() > work_end:
        return False

    break_start_raw = str(employee_data.get("break_start") or "").strip()
    break_end_raw = str(employee_data.get("break_end") or "").strip()

    # A break must have both start and end values.
    if bool(break_start_raw) != bool(break_end_raw):
        return False

    if break_start_raw and break_end_raw:
        try:
            break_start = Time.fromisoformat(break_start_raw)
            break_end = Time.fromisoformat(break_end_raw)
        except ValueError:
            return False

        if break_start >= break_end:
            return False

        break_start_dt = datetime.combine(booking_date, break_start)
        break_end_dt = datetime.combine(booking_date, break_end)

        if time_ranges_overlap(start, end, break_start_dt, break_end_dt):
            return False

    return True


@app.delete("/api/{kind}/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource(
    kind: str,
    resource_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if kind not in KINDS:
        raise HTTPException(
            status_code=404,
            detail="Unknown resource type",
        )

    row = db.scalar(
        select(Resource).where(
            Resource.id == resource_id,
            Resource.organization_id == user.organization_id,
            Resource.kind == kind,
        )
    )

    if not row:
        raise HTTPException(
            status_code=404,
            detail="Record not found",
        )

    # Do not delete an employee who is assigned to an appointment.
    if kind == "employees":
        appointments = db.scalars(
            select(Resource).where(
                Resource.organization_id == user.organization_id,
                Resource.kind == "appointments",
            )
        ).all()

        assigned = any(
            (appointment.data or {}).get("employee_id") == resource_id
            and str((appointment.data or {}).get("status", "")).lower()
            not in {"cancelled", "completed", "refunded", "no-show"}
            for appointment in appointments
        )

        if assigned:
            raise HTTPException(
                status_code=409,
                detail="This employee is assigned to an active appointment.",
            )

    db.delete(row)
    db.commit()

    return None


# ==========================================
# BILLING, INVOICE PDF AND PRIVACY EXPORT
# ==========================================

def _stripe_client():
    secret = os.getenv("STRIPE_SECRET_KEY", "").strip()
    if not secret:
        raise HTTPException(status_code=503, detail="Online payments are not configured.")
    import stripe
    stripe.api_key = secret
    return stripe


@app.post("/api/payments/{payment_id}/checkout")
def create_payment_checkout(
    payment_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Create a Stripe Checkout Session for an existing organization payment record."""
    stripe_client = _stripe_client()
    row = db.scalar(select(Resource).where(
        Resource.id == payment_id,
        Resource.organization_id == user.organization_id,
        Resource.kind == "payments",
    ))
    if not row:
        raise HTTPException(status_code=404, detail="Payment record not found.")
    data = dict(row.data or {})
    if str(data.get("status", "")).lower() in {"paid", "completed", "succeeded"}:
        raise HTTPException(status_code=409, detail="This payment is already marked as paid.")
    try:
        amount = round(float(data.get("amount", 0)), 2)
    except (TypeError, ValueError):
        amount = 0
    if amount <= 0:
        raise HTTPException(status_code=422, detail="Payment amount must be greater than zero.")
    success_url = os.getenv("STRIPE_SUCCESS_URL", "").strip()
    cancel_url = os.getenv("STRIPE_CANCEL_URL", "").strip()
    if not success_url.startswith("https://") or not cancel_url.startswith("https://"):
        raise HTTPException(status_code=503, detail="Configure HTTPS Stripe success and cancel URLs.")
    try:
        session = stripe_client.checkout.Session.create(
            mode="payment",
            line_items=[{
                "price_data": {
                    "currency": "eur",
                    "product_data": {"name": str(data.get("description") or data.get("reference") or f"ServiceOS payment {payment_id}")[:120]},
                    "unit_amount": int(round(amount * 100)),
                },
                "quantity": 1,
            }],
            success_url=success_url + ("&" if "?" in success_url else "?") + "session_id={CHECKOUT_SESSION_ID}",
            cancel_url=cancel_url,
            client_reference_id=str(payment_id),
            metadata={"serviceos_payment_id": str(payment_id), "organization_id": str(user.organization_id)},
        )
    except Exception as exc:
        logging.exception("Stripe checkout session creation failed")
        raise HTTPException(status_code=502, detail="Could not create checkout session.") from exc
    data["stripe_checkout_session_id"] = session.id
    row.data = data
    db.commit()
    return {"checkout_url": session.url, "session_id": session.id}


@app.post("/api/webhooks/stripe")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """Only verified Stripe webhook events can mark a payment as paid."""
    import stripe
    secret = os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()
    if not secret:
        raise HTTPException(status_code=503, detail="Stripe webhook is not configured.")
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, signature, secret)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature.") from exc

    if event["type"] == "checkout.session.completed":
        session = event["data"]["object"]
        payment_id = (session.get("metadata") or {}).get("serviceos_payment_id")
        organization_id = (session.get("metadata") or {}).get("organization_id")
        if payment_id and organization_id and session.get("payment_status") == "paid":
            row = db.scalar(select(Resource).where(
                Resource.id == int(payment_id),
                Resource.organization_id == int(organization_id),
                Resource.kind == "payments",
            ))
            if row:
                data = dict(row.data or {})
                if data.get("stripe_checkout_session_id") == session.get("id"):
                    data["status"] = "Paid"
                    data["payment_method"] = "Stripe"
                    data["stripe_payment_intent_id"] = session.get("payment_intent")
                    data["paid_at"] = datetime.now(timezone.utc).isoformat()
                    row.data = data
                    db.commit()
    return {"received": True}


@app.get("/api/invoices/{invoice_id}/pdf")
def download_invoice_pdf(
    invoice_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Generate a basic PDF copy of an invoice resource."""
    row = db.scalar(select(Resource).where(
        Resource.id == invoice_id,
        Resource.organization_id == user.organization_id,
        Resource.kind == "invoices",
    ))
    if not row:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="PDF generation dependency is unavailable.") from exc
    data = row.data or {}
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    y = height - 70
    pdf.setTitle(f"Invoice {data.get('invoice_number') or invoice_id}")
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(55, y, "INVOICE")
    y -= 42
    pdf.setFont("Helvetica", 10)
    fields = [
        ("Invoice number", data.get("invoice_number") or f"INV-{invoice_id}"),
        ("Invoice date", data.get("invoice_date", "")),
        ("Due date", data.get("due_date", "")),
        ("Business / issuer", data.get("business_name", "")),
        ("Customer", data.get("customer_name", data.get("customer", ""))),
        ("Description", data.get("description", "")),
        ("Net amount", data.get("net_amount", "")),
        ("VAT rate (%)", data.get("vat_rate", "")),
        ("VAT amount", data.get("vat_amount", "")),
        ("Total amount (EUR)", data.get("amount", "")),
        ("Status", data.get("status", "")),
    ]
    for label, value in fields:
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(55, y, f"{label}:")
        pdf.setFont("Helvetica", 10)
        pdf.drawString(170, y, str(value)[:100])
        y -= 23
        if y < 70:
            pdf.showPage()
            y = height - 60
    pdf.setFont("Helvetica-Oblique", 8)
    pdf.drawString(55, 45, "Generated by ServiceOS. Verify tax and statutory invoice details before issuing.")
    pdf.save()
    buffer.seek(0)
    filename = f"invoice-{invoice_id}.pdf"
    return Response(
        content=buffer.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/privacy/export")
def export_personal_workspace_data(
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Export the authenticated user's workspace data as JSON for data portability."""
    organization = db.get(Organization, user.organization_id)
    rows = db.scalars(select(Resource).where(
        Resource.organization_id == user.organization_id
    ).order_by(Resource.created_at.asc())).all()
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {"id": user.id, "name": user.name, "email": user.email},
        "organization": {
            "id": organization.id if organization else None,
            "name": organization.name if organization else None,
            "slug": organization.slug if organization else None,
        },
        "resources": [
            {"id": row.id, "kind": row.kind, "data": {
                key: value for key, value in (row.data or {}).items()
                if key != "manage_token_hash"
            }, "created_at": row.created_at.isoformat() if row.created_at else None}
            for row in rows
        ],
    }
