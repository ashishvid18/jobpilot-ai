
import os
import logging

import httpx

from jobs.providers.base import JobProvider
from jobs.schemas import JobSearchQuery, JobSearchResponse, JobListing


logger = logging.getLogger(__name__)


class AdzunaProvider(JobProvider):
    """Search job listings using the official Adzuna API."""

    provider_name = "adzuna"

    BASE_URL = "https://api.adzuna.com/v1/api"

    def __init__(self):
        self.app_id = os.getenv("ADZUNA_APP_ID")
        self.app_key = os.getenv("ADZUNA_APP_KEY")

    async def search_jobs(
        self,
        search_query: JobSearchQuery
    ) -> JobSearchResponse:

        if not self.app_id or not self.app_key:
            raise RuntimeError(
                "Adzuna credentials are missing. "
                "Configure ADZUNA_APP_ID and ADZUNA_APP_KEY in backend/.env."
            )

        country = search_query.country.lower()

        url = (
            f"{self.BASE_URL}/jobs/"
            f"{country}/search/{search_query.page}"
        )

        params = {
            "app_id": self.app_id,
            "app_key": self.app_key,
            "what": search_query.query,
            "results_per_page": search_query.results_per_page,
            "content-type": "application/json",
        }

        if search_query.location:
            params["where"] = search_query.location

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.get(url, params=params)
                response.raise_for_status()
                data = response.json()

        except httpx.TimeoutException as exc:
            logger.warning("Adzuna request timed out")
            raise RuntimeError("Adzuna took too long to respond.") from exc

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Adzuna returned HTTP status %s",
                exc.response.status_code
            )
            raise RuntimeError(
                f"Adzuna API request failed with status "
                f"{exc.response.status_code}."
            ) from exc

        except httpx.RequestError as exc:
            logger.exception("Could not connect to Adzuna")
            raise RuntimeError(
                "Could not connect to the Adzuna API."
            ) from exc

        jobs = []

        for item in data.get("results", []):
            company_data = item.get("company") or {}
            location_data = item.get("location") or {}
            category_data = item.get("category") or {}

            job = JobListing(
                provider=self.provider_name,
                external_id=str(item.get("id", "")),
                title=item.get("title") or "Untitled job",
                company=company_data.get("display_name"),
                location=location_data.get("display_name"),
                description=item.get("description"),
                apply_url=item.get("redirect_url"),
                source_url=item.get("redirect_url"),
                category=category_data.get("label"),
                employment_type=item.get("contract_time"),
                salary_min=item.get("salary_min"),
                salary_max=item.get("salary_max"),
                posted_at=item.get("created"),
            )

            jobs.append(job)

        return JobSearchResponse(
            query=search_query.query,
            total_results=data.get("count", len(jobs)),
            provider=self.provider_name,
            jobs=jobs,
        )
