
from datetime import datetime, timezone

from sqlalchemy import (
    String,
    DateTime,
    ForeignKey,
    JSON,
    Boolean,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(180))
    slug: Mapped[str] = mapped_column(
        String(200),
        unique=True,
        index=True,
        nullable=False,
        default="",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
    )

    users = relationship("User", back_populates="organization")
    resources = relationship("Resource", back_populates="organization")
    business_profile = relationship(
        "BusinessProfile",
        back_populates="organization",
        uselist=False,
        cascade="all, delete-orphan",
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        index=True,
    )
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
    )
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
    )

    organization = relationship("Organization", back_populates="users")


class Resource(Base):
    __tablename__ = "resources"

    id: Mapped[int] = mapped_column(primary_key=True)
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        index=True,
    )
    kind: Mapped[str] = mapped_column(String(40), index=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow,
    )

    organization = relationship("Organization", back_populates="resources")


class BusinessProfile(Base):
    """
    Public marketplace profile for an organization.
    Each organization can have one public business profile.
    """

    __tablename__ = "business_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)

    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        unique=True,
        index=True,
    )

    display_name: Mapped[str] = mapped_column(String(180))
    tagline: Mapped[str] = mapped_column(
        String(240),
        default="",
    )
    description: Mapped[str] = mapped_column(
        Text,
        default="",
    )
    category: Mapped[str] = mapped_column(
        String(100),
        index=True,
    )
    city: Mapped[str] = mapped_column(
        String(120),
        index=True,
    )
    service_area: Mapped[str] = mapped_column(
        String(240),
        default="",
    )
    phone: Mapped[str] = mapped_column(
        String(40),
        default="",
    )
    logo_url: Mapped[str] = mapped_column(
        String(1000),
        default="",
    )
    cover_image_url: Mapped[str] = mapped_column(
        String(1000),
        default="",
    )

    is_published: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow,
    )

    organization = relationship(
        "Organization",
        back_populates="business_profile",
    )
