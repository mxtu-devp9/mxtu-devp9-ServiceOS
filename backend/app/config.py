from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://serviceos:serviceos_local_password@localhost:5432/serviceos"
    jwt_secret: str = "change-me"
    access_token_minutes: int = 720
    cors_origins: str = "http://localhost:3000"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()


def validate_production_settings() -> None:
    """Fail fast when production is configured with unsafe defaults."""
    import os
    environment = os.getenv("ENVIRONMENT", "development").lower()
    if environment == "production":
        if settings.jwt_secret == "change-me" or len(settings.jwt_secret) < 48:
            raise RuntimeError("JWT_SECRET must be a unique secret of at least 48 characters in production.")
        if not settings.database_url.startswith("postgresql"):
            raise RuntimeError("Production DATABASE_URL must use PostgreSQL.")
