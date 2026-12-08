
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


class JobSearchQuery(BaseModel):
    """Filters provided by the user when searching for jobs."""

    query: str = Field(min_length=2, max_length=120)

    # "jobs" searches job titles and descriptions.
    # "company" searches company names.
    search_type: Literal["jobs", "company"] = "jobs"

    country: str = "in"
    location: str | None = None

    posted_within: Literal["24h", "7d", "30d", "any"] = "any"

    page: int = Field(default=1, ge=1)
    results_per_page: int = Field(default=20, ge=1, le=50)


class JobListing(BaseModel):
    """Standard format used by JobPilot AI for every job provider."""

    provider: str
    external_id: str

    title: str
    company: str | None = None
    location: str | None = None

    description: str | None = None
    apply_url: str | None = None
    source_url: str | None = None

    category: str | None = None
    employment_type: str | None = None

    salary_min: float | None = None
    salary_max: float | None = None
    salary_currency: str | None = None

    posted_at: datetime | None = None

    fetched_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )


    # Personalized recommendation metadata
    match_score: int | None = None
    matched_skills: list[str] = Field(default_factory=list)
    unmatched_profile_skills: list[str] = Field(default_factory=list)
    match_reasons: list[str] = Field(default_factory=list)



class JobSearchResponse(BaseModel):
    """Response returned by the JobPilot AI job-search endpoint."""

    query: str
    total_results: int
    provider: str
    jobs: list[JobListing] = Field(default_factory=list)
