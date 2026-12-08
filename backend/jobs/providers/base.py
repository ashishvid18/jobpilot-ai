
from abc import ABC, abstractmethod

from jobs.schemas import JobSearchQuery, JobSearchResponse


class JobProvider(ABC):
    """
    Common interface for all job-search providers.

    Every provider (Adzuna, Indeed, etc.)
    must implement the search_jobs method.
    """

    provider_name: str = "unknown"

    @abstractmethod
    async def search_jobs(
        self,
        search_query: JobSearchQuery
    ) -> JobSearchResponse:
        """
        Search for jobs and return normalized results.
        """
        pass
