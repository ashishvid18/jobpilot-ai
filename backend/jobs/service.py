
import os
import re
import logging

from datetime import datetime, timezone, timedelta

from jobs.schemas import JobSearchQuery, JobSearchResponse
from jobs.providers.greenhouse import GreenhouseProvider
from jobs.providers.lever import LeverProvider
from jobs.providers.jooble import JoobleProvider

logger = logging.getLogger(__name__)

# Maximum number of jobs fetched from each provider per search.
PROVIDER_FETCH_LIMIT = 50


def get_provider_config():
    """Read configured public job boards from environment variables."""

    greenhouse_boards = [
        item.strip()
        for item in os.getenv("GREENHOUSE_BOARD_TOKENS", "").split(",")
        if item.strip()
    ]

    lever_sites = [
        item.strip()
        for item in os.getenv("LEVER_SITE_NAMES", "").split(",")
        if item.strip()
    ]

    return greenhouse_boards, lever_sites


def get_posted_timestamp(job):
    """Convert a job's publication date into a sortable timestamp."""

    posted_at = job.posted_at

    if posted_at is None:
        return 0

    if posted_at.tzinfo is None:
        posted_at = posted_at.replace(tzinfo=timezone.utc)

    return posted_at.timestamp()


def normalize_text(value: str) -> str:
    """Normalize text for case-insensitive matching."""

    return re.sub(r"\s+", " ", str(value).casefold()).strip()


def get_job_text(job) -> str:
    """Build searchable text from available job listing fields."""

    values = [
        job.title,
        job.company,
        job.location,
        job.description,
        job.category,
        job.employment_type,
    ]

    return normalize_text(
        " ".join(str(value) for value in values if value)
    )


def contains_term(text: str, term: str) -> bool:
    """Check whether a profile term appears in job text."""

    normalized_term = normalize_text(term)

    if not normalized_term:
        return False

    return normalized_term in text


def get_experience_overlap(experience_items: list[str], job_text: str) -> float:
    """
    Estimate textual relevance between stated experience and a job.
    This is not an eligibility or years-of-experience assessment.
    """

    stop_words = {
        "and", "the", "for", "with", "from", "into", "using",
        "used", "worked", "work", "experience", "project",
        "projects", "developed", "built", "created", "in",
        "on", "at", "to", "of", "a", "an", "is", "as",
    }

    profile_tokens = set()

    for item in experience_items:
        tokens = re.findall(r"[a-zA-Z0-9+#.]+", item.casefold())
        profile_tokens.update(
            token for token in tokens
            if len(token) > 2 and token not in stop_words
        )

    if not profile_tokens:
        return 0.0

    job_tokens = set(
        re.findall(r"[a-zA-Z0-9+#.]+", job_text.casefold())
    )

    overlap = profile_tokens.intersection(job_tokens)

    return len(overlap) / len(profile_tokens)


def score_job(job, profile: dict) -> None:
    """
    Attach an explainable profile-match score to a job.

    Weights:
    - Skills: 40
    - Preferred roles: 25
    - Experience relevance: 15
    - Location/work mode: 10
    - Industry: 10

    Missing profile information is excluded from the denominator
    rather than being treated as a mismatch.
    """

    job_text = get_job_text(job)

    skills = profile.get("skills") or []
    roles = profile.get("preferred_roles") or []
    experience = profile.get("experience") or []
    locations = profile.get("preferred_locations") or []
    industries = profile.get("preferred_industries") or []
    work_mode = profile.get("work_mode")
    work_mode_text = work_mode.strip() if isinstance(work_mode, str) else ""

    weighted_score = 0.0
    available_weight = 0.0

    matched_skills = []
    unmatched_profile_skills = []
    reasons = []

    # 1. Skills match: 40%
    if skills:
        matched_skills = [
            skill for skill in skills
            if contains_term(job_text, skill)
        ]

        unmatched_profile_skills = [
            skill for skill in skills
            if skill not in matched_skills
        ]

        skill_score = len(matched_skills) / len(skills)

        weighted_score += skill_score * 40
        available_weight += 40

        if matched_skills:
            reasons.append(
                "Your skills match: "
                + ", ".join(matched_skills[:5])
            )

    # 2. Preferred role match: 25%
    if roles:
        matched_roles = [
            role for role in roles
            if contains_term(job_text, role)
        ]

        role_score = len(matched_roles) / len(roles)

        weighted_score += role_score * 25
        available_weight += 25

        if matched_roles:
            reasons.append(
                "The listing aligns with your preferred roles: "
                + ", ".join(matched_roles[:3])
            )

    # 3. Experience relevance: 15%
    if experience:
        experience_score = get_experience_overlap(
            experience,
            job_text,
        )

        weighted_score += experience_score * 15
        available_weight += 15

        if experience_score >= 0.25:
            reasons.append(
                "The job description shares terminology "
                "with your stated experience."
            )

    # 4. Location and work mode: 10%
    location_available = bool(locations)
    work_mode_available = bool(work_mode_text)

    if location_available or work_mode_available:
        location_score = 0.0
        work_mode_score = 0.0
        signal_count = 0

        if location_available:
            signal_count += 1
            location_score = float(
                any(
                    contains_term(job_text, location)
                    for location in locations
                )
            )

        if work_mode_available:
            signal_count += 1
            mode = normalize_text(work_mode_text)

            remote_terms = ("remote", "work from home", "wfh")
            hybrid_terms = ("hybrid",)
            onsite_terms = ("onsite", "on-site", "office based")

            if mode == "remote":
                work_mode_score = float(
                    any(term in job_text for term in remote_terms)
                )
            elif mode == "hybrid":
                work_mode_score = float(
                    any(term in job_text for term in hybrid_terms)
                )
            elif mode in ("onsite", "on-site", "office"):
                work_mode_score = float(
                    any(term in job_text for term in onsite_terms)
                )
            else:
                # Unknown work-mode preferences are not scored.
                signal_count -= 1

        if signal_count > 0:
            combined_score = (
                location_score + work_mode_score
            ) / signal_count

            weighted_score += combined_score * 10
            available_weight += 10

            if location_score:
                reasons.append(
                    "The listing mentions one of your preferred locations."
                )

            if work_mode_score:
                reasons.append(
                    "The listing appears consistent with your work-mode preference."
                )

    # 5. Preferred industry match: 10%
    if industries:
        matched_industries = [
            industry for industry in industries
            if contains_term(job_text, industry)
        ]

        industry_score = len(matched_industries) / len(industries)

        weighted_score += industry_score * 10
        available_weight += 10

        if matched_industries:
            reasons.append(
                "The listing mentions your preferred industry: "
                + ", ".join(matched_industries[:3])
            )

    # Do not manufacture a score when the profile has no useful signals.
    if available_weight == 0:
        job.match_score = None
        job.matched_skills = []
        job.unmatched_profile_skills = []
        job.match_reasons = [
            "Add career profile information to receive personalized recommendations."
        ]
        return

    final_score = round(
        (weighted_score / available_weight) * 100
    )

    job.match_score = max(0, min(100, final_score))
    job.matched_skills = matched_skills
    job.unmatched_profile_skills = unmatched_profile_skills
    job.match_reasons = reasons or [
        "No direct profile matches were found in the available listing text."
    ]


async def search_all_jobs(
    search_query: JobSearchQuery,
    career_profile: dict | None = None,
) -> JobSearchResponse:
    """
    Search configured providers, combine results, remove duplicates,
    apply date filters, personalize job-first searches, and paginate.
    """

    greenhouse_boards, lever_sites = get_provider_config()

    providers = []

    for board_token in greenhouse_boards:
        providers.append(
            GreenhouseProvider(board_token=board_token)
        )

    for site_name in lever_sites:
        providers.append(
            LeverProvider(site_name=site_name)
        )

    if os.getenv("JOOBLE_API_KEY"):
        providers.append(JoobleProvider())

    if not providers:
        return JobSearchResponse(
            query=search_query.query,
            total_results=0,
            provider="hybrid",
            jobs=[],
        )

    provider_query = search_query.model_copy(
        update={
            "page": 1,
            "results_per_page": PROVIDER_FETCH_LIMIT,
        }
    )

    all_jobs = []

    for provider in providers:
        try:
            result = await provider.search_jobs(provider_query)
            all_jobs.extend(result.jobs)

            logger.info(
                "Fetched %s jobs from %s",
                len(result.jobs),
                provider.provider_name,
            )

        except Exception:
            logger.exception(
                "Job search failed for provider %s",
                provider.provider_name,
            )

    # Apply posting-date filter.
    now = datetime.now(timezone.utc)

    date_cutoff = {
        "24h": now - timedelta(hours=24),
        "7d": now - timedelta(days=7),
        "30d": now - timedelta(days=30),
    }.get(search_query.posted_within)

    if date_cutoff:
        filtered_jobs = []

        for job in all_jobs:
            if job.posted_at is None:
                continue

            posted_at = job.posted_at

            if posted_at.tzinfo is None:
                posted_at = posted_at.replace(tzinfo=timezone.utc)

            if posted_at >= date_cutoff:
                filtered_jobs.append(job)

        all_jobs = filtered_jobs

    # Remove duplicate listings.
    unique_jobs = {}

    for job in all_jobs:
        unique_key = (job.provider, job.external_id)

        if unique_key not in unique_jobs:
            unique_jobs[unique_key] = job

    combined_jobs = list(unique_jobs.values())

    # Personalized ranking applies to job-first searches.
    # Company-first searches retain newest-first ordering.
    if search_query.search_type == "jobs" and career_profile:
        for job in combined_jobs:
            score_job(job, career_profile)

        combined_jobs.sort(
            key=lambda job: (
                job.match_score is not None,
                job.match_score if job.match_score is not None else -1,
                get_posted_timestamp(job),
            ),
            reverse=True,
        )

    else:
        combined_jobs.sort(
            key=get_posted_timestamp,
            reverse=True,
        )

    total_results = len(combined_jobs)

    # Paginate once after all provider results are combined.
    start = (
        (search_query.page - 1)
        * search_query.results_per_page
    )

    end = start + search_query.results_per_page

    return JobSearchResponse(
        query=search_query.query,
        total_results=total_results,
        provider="hybrid",
        jobs=combined_jobs[start:end],
    )
