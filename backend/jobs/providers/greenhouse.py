
import logging
from datetime import timezone

import httpx

from jobs.providers.base import JobProvider
from jobs.schemas import JobSearchQuery, JobSearchResponse, JobListing

logger = logging.getLogger(__name__)

def parse_greenhouse_date(value):
    """Convert a Greenhouse ISO timestamp into a timezone-aware datetime."""

    if not value:
        return None

    from datetime import datetime

    try:
        parsed = datetime.fromisoformat(
            value.replace("Z", "+00:00")
        )

        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)

        return parsed.astimezone(timezone.utc)

    except (ValueError, TypeError, AttributeError):
        logger.warning(
            "Could not parse Greenhouse publication date: %s",
            value
        )
        return None

class GreenhouseProvider(JobProvider):
    """Fetch public job listings from a Greenhouse company board."""

    provider_name = "greenhouse"

    BASE_URL = "https://boards-api.greenhouse.io/v1/boards"

    def __init__(self, board_token: str):
        self.board_token = board_token.strip()

        if not self.board_token:
            raise ValueError("A Greenhouse board token is required.")

    async def search_jobs(
        self, search_query: JobSearchQuery
    ) -> JobSearchResponse:
        jobs_url = f"{self.BASE_URL}/{self.board_token}/jobs"
        board_url = f"{self.BASE_URL}/{self.board_token}"

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                # Fetch the company's public job board information.
                board_response = await client.get(board_url)
                board_response.raise_for_status()
                board_data = board_response.json()

                # Fetch published jobs with their descriptions.
                jobs_response = await client.get(
                    jobs_url,
                    params={"content": "true"}
                )
                jobs_response.raise_for_status()
                jobs_data = jobs_response.json()

        except httpx.TimeoutException as exc:
            logger.warning("Greenhouse request timed out.")
            raise RuntimeError(
                "Greenhouse took too long to respond."
            ) from exc

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Greenhouse returned HTTP status %s.",
                exc.response.status_code
            )
            raise RuntimeError(
                "Greenhouse API request failed."
            ) from exc

        except httpx.RequestError as exc:
            logger.exception("Could not connect to Greenhouse.")
            raise RuntimeError(
                "Could not connect to Greenhouse."
            ) from exc

        company_name = board_data.get("name")
        normalized_jobs = []

        keyword = search_query.query.casefold()
        location_filter = (
            search_query.location.casefold()
            if search_query.location
            else None
        )

        for item in jobs_data.get("jobs", []):
            location_data = item.get("location") or {}
            location = location_data.get("name")

            departments = item.get("departments") or []
            department_names = [
                department.get("name", "")
                for department in departments
            ]

            description = item.get("content") or ""

            # Apply keyword filtering to the available job information.
            searchable_text = " ".join([
                item.get("title") or "",
                description,
                " ".join(department_names),
                location or "",
            ]).casefold()

            if keyword not in searchable_text:
                continue

            if location_filter and (
                location_filter not in (location or "").casefold()
            ):
                continue

            job = JobListing(
                provider=self.provider_name,
                external_id=str(item.get("id", "")),
                title=item.get("title") or "Untitled job",
                company=company_name,
                location=location,
                description=description,
                apply_url=item.get("absolute_url"),
                source_url=item.get("absolute_url"),
                category=", ".join(
                    name for name in department_names if name
                ) or None,
                posted_at=parse_greenhouse_date(
                    item.get("first_published")
                ),
            )
            normalized_jobs.append(job)

        # Sort newer published jobs first.
        def posted_timestamp(job: JobListing) -> float:
            if job.posted_at is None:
                return 0

            posted_at = job.posted_at
            if posted_at.tzinfo is None:
                posted_at = posted_at.replace(tzinfo=timezone.utc)

            return posted_at.timestamp()

        normalized_jobs.sort(
            key=posted_timestamp,
            reverse=True,
        )

        total_results = len(normalized_jobs)

        return JobSearchResponse(
            query=search_query.query,
            total_results=total_results,
            provider=self.provider_name,
            jobs=normalized_jobs,
        )