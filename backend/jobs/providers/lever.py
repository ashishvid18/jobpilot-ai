
import logging
from datetime import datetime, timezone, timedelta

import httpx

from jobs.providers.base import JobProvider
from jobs.schemas import JobSearchQuery, JobSearchResponse, JobListing


logger = logging.getLogger(__name__)


def parse_lever_date(value):
    """Convert Lever's Unix timestamp in milliseconds to UTC."""

    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return None

    try:
        return datetime.fromtimestamp(
            value / 1000,
            tz=timezone.utc
        )
    except (ValueError, OverflowError, OSError, TypeError):
        logger.warning("Could not parse Lever timestamp: %s", value)
        return None


class LeverProvider(JobProvider):
    """Fetch public job listings from a Lever company site."""

    provider_name = "lever"

    BASE_URL = "https://api.lever.co/v0/postings"

    def __init__(
        self,
        site_name: str,
        company_name: str | None = None
    ):
        self.site_name = site_name.strip()
        self.company_name = company_name

        if not self.site_name:
            raise ValueError("A Lever site name is required.")

    async def search_jobs(
        self,
        search_query: JobSearchQuery
    ) -> JobSearchResponse:

        url = f"{self.BASE_URL}/{self.site_name}"

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.get(
                    url,
                    params={"mode": "json"}
                )
                response.raise_for_status()
                data = response.json()

        except httpx.TimeoutException as exc:
            logger.warning("Lever request timed out.")
            raise RuntimeError(
                "Lever took too long to respond."
            ) from exc

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Lever returned HTTP status %s.",
                exc.response.status_code
            )
            raise RuntimeError(
                "Lever API request failed."
            ) from exc

        except httpx.RequestError as exc:
            logger.exception("Could not connect to Lever.")
            raise RuntimeError(
                "Could not connect to Lever."
            ) from exc

        normalized_jobs = []

        keyword = search_query.query.casefold()

        location_filter = (
            search_query.location.casefold()
            if search_query.location
            else None
        )

        # Calculate the cutoff for the selected posting-date filter.
        now = datetime.now(timezone.utc)

        date_cutoff = {
            "24h": now - timedelta(hours=24),
            "7d": now - timedelta(days=7),
            "30d": now - timedelta(days=30),
        }.get(search_query.posted_within)

        for item in data:
            external_id = item.get("id")

            # Skip records without a stable provider ID.
            if not external_id:
                continue

            categories = item.get("categories") or {}

            title = item.get("text") or "Untitled job"
            location = categories.get("location")

            description = (
                item.get("descriptionPlain")
                or item.get("description")
                or ""
            )

            team = categories.get("team")
            commitment = categories.get("commitment")

            searchable_text = " ".join([
                title,
                description,
                location or "",
                team or "",
                commitment or "",
            ]).casefold()

            if keyword not in searchable_text:
                continue

            if location_filter and (
                location_filter not in (location or "").casefold()
            ):
                continue

            posted_at = parse_lever_date(item.get("createdAt"))

            # Exclude jobs with missing or older dates when a date
            # filter is explicitly selected.
            if date_cutoff:
                if posted_at is None or posted_at < date_cutoff:
                    continue

            job = JobListing(
                provider=self.provider_name,
                external_id=str(external_id),
                title=title,
                company=self.company_name or self.site_name,
                location=location,
                description=description,
                apply_url=item.get("applyUrl"),
                source_url=item.get("hostedUrl"),
                category=team,
                employment_type=commitment,
                posted_at=posted_at,
            )

            normalized_jobs.append(job)

        normalized_jobs.sort(
            key=lambda job: job.posted_at or datetime.min.replace(
                tzinfo=timezone.utc
            ),
            reverse=True
        )

        total_results = len(normalized_jobs)

        return JobSearchResponse(
            query=search_query.query,
            total_results=total_results,
            provider=self.provider_name,
            jobs=normalized_jobs,
        )
