
import os
import logging
from datetime import datetime, timezone

import httpx

from jobs.schemas import JobSearchQuery, JobSearchResponse, JobListing
from jobs.providers.base import JobProvider

logger = logging.getLogger(__name__)


class JoobleProvider(JobProvider):
    provider_name = "jooble"

    BASE_URL = "https://in.jooble.org/api"

    async def search_jobs(
        self,
        search_query: JobSearchQuery
    ) -> JobSearchResponse:

        api_key = os.getenv("JOOBLE_API_KEY")

        if not api_key:
            raise RuntimeError("Jooble API key is not configured.")

        # The current API key is registered for India.
        if search_query.country.lower() != "in":
            raise ValueError(
                "The configured Jooble API key supports India only. "
                "A separate country-specific key is required."
            )

        url = f"{self.BASE_URL}/{api_key}"

        payload = {
            "keywords": search_query.query,
            "location": search_query.location or "India",
            "page": str(search_query.page),
            "ResultOnPage": str(search_query.results_per_page),
            "companysearch": search_query.search_type == "company",
        }

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.post(url, json=payload)
                response.raise_for_status()

                data = response.json()

        except httpx.TimeoutException:
            raise RuntimeError("Jooble search timed out. Please try again.")

        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code

            if status_code == 403:
                message = "Jooble rejected the API key."
            elif status_code == 429:
                message = "Jooble daily API request limit reached."
            else:
                message = f"Jooble API returned HTTP {status_code}."

            logger.warning("Jooble request failed: HTTP %s", status_code)
            raise RuntimeError(message)

        except httpx.RequestError:
            raise RuntimeError("Could not connect to Jooble.")

        jobs = []

        for item in data.get("jobs", []):
            posted_at = None
            updated = item.get("updated")

            if updated:
                try:
                    posted_at = datetime.fromisoformat(
                        updated.replace("Z", "+00:00")
                    )

                    if posted_at.tzinfo is None:
                        posted_at = posted_at.replace(tzinfo=timezone.utc)

                    posted_at = posted_at.astimezone(timezone.utc)

                except (ValueError, TypeError, AttributeError):
                    posted_at = None

            job = JobListing(
                provider=self.provider_name,
                external_id=str(item.get("id", "")),
                title=item.get("title") or "Untitled job",
                company=item.get("company"),
                location=item.get("location"),
                description=item.get("snippet"),
                apply_url=item.get("link"),
                source_url=item.get("link"),
                employment_type=item.get("type"),
                posted_at=posted_at,
            )

            jobs.append(job)

        return JobSearchResponse(
            query=search_query.query,
            total_results=int(data.get("totalCount", len(jobs))),
            provider=self.provider_name,
            jobs=jobs,
        )
