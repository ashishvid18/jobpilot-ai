
import asyncio
import os

from dotenv import load_dotenv

load_dotenv()

# Use Spotify's public Lever board for testing.
os.environ["LEVER_SITE_NAMES"] = "spotify"

from jobs.schemas import JobSearchQuery
from jobs.service import search_all_jobs


async def test():
    all_ids = []

    for page in [1, 2, 3]:
        query = JobSearchQuery(
            query="Research",
            posted_within="any",
            page=page,
            results_per_page=5,
        )

        result = await search_all_jobs(query)

        print(f"\nPage: {page}")
        print("Total matching:", result.total_results)
        print("Jobs returned:", len(result.jobs))

        for job in result.jobs:
            print(job.external_id, "|", job.title)
            all_ids.append(job.external_id)

    print("\nTotal IDs collected:", len(all_ids))
    print("Unique IDs:", len(set(all_ids)))
    print("Duplicate IDs:", len(all_ids) != len(set(all_ids)))


if __name__ == "__main__":
    asyncio.run(test())
