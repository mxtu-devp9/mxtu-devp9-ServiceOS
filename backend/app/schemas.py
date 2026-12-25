from pydantic import BaseModel, EmailStr, Field
from typing import Any


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    organization_name: str = Field(min_length=2, max_length=180)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ResourceIn(BaseModel):
    data: dict[str, Any]


class PublicBookingIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(min_length=5, max_length=40)
    email: EmailStr | None = None
    service_id: int = Field(gt=0)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    notes: str = Field(default="", max_length=1000)


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    organization_id: int
    organization_name: str
    
class BusinessProfileIn(BaseModel):
    display_name: str = Field(min_length=2, max_length=180)
    tagline: str = Field(default="", max_length=240)
    description: str = Field(default="", max_length=5000)
    category: str = Field(min_length=2, max_length=100)
    city: str = Field(min_length=2, max_length=120)
    service_area: str = Field(default="", max_length=240)
    phone: str = Field(default="", max_length=40)
    logo_url: str = Field(default="", max_length=1000)
    cover_image_url: str = Field(default="", max_length=1000)
    is_published: bool = False