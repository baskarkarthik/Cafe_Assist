import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    project_id: str
    region: str
    gemini_api_key: str
    gemini_model: str
    database_url: str
    sql_host: str
    sql_user: str
    sql_password: str
    sql_db_name: str
    firebase_project_id: str
    require_firebase_auth: bool
    demo_admin_passcode: str
    static_dir: str


def get_settings() -> Settings:
    project_id = os.getenv("GOOGLE_CLOUD_PROJECT", "popup-991a91")
    region = os.getenv("GOOGLE_CLOUD_REGION", "asia-south1")
    sql_host = os.getenv("SQL_HOST", "")
    sql_user = os.getenv("SQL_USER", "zerowaste_app")
    sql_password = os.getenv("SQL_PASSWORD", "")
    sql_db_name = os.getenv("SQL_DB_NAME", "zerowaste")

    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        if sql_host and sql_password:
            # Cloud SQL Unix socket or TCP host via psycopg3
            if sql_host.startswith("/"):
                database_url = (
                    f"postgresql+psycopg://{sql_user}:{sql_password}@/{sql_db_name}"
                    f"?host={sql_host}"
                )
            else:
                database_url = (
                    f"postgresql+psycopg://{sql_user}:{sql_password}@{sql_host}:5432/{sql_db_name}"
                )
        else:
            # Local zero-config SQLite store for offline development & pytest
            database_url = "sqlite:///./zerowaste_local.db"

    return Settings(
        project_id=project_id,
        region=region,
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip(),
        database_url=database_url,
        sql_host=sql_host,
        sql_user=sql_user,
        sql_password=sql_password,
        sql_db_name=sql_db_name,
        firebase_project_id=os.getenv("FIREBASE_PROJECT_ID", project_id),
        require_firebase_auth=os.getenv("REQUIRE_FIREBASE_AUTH", "false").lower() == "true",
        demo_admin_passcode=os.getenv("DEMO_ADMIN_PASSCODE", "cafe-demo-2026"),
        static_dir=os.getenv("STATIC_DIR", os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "dist"))),
    )
