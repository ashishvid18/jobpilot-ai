
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

type SearchType = "jobs" | "company";

type JobListing = {
  provider: string;
  external_id: string;
  title: string;
  company: string | null;
  location: string | null;
  description: string | null;
  apply_url: string | null;
  source_url: string | null;
  category: string | null;
  employment_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  posted_at: string | null;

  // Personalized job matching
  match_score?: number | null;
  matched_skills?: string[];
  unmatched_profile_skills?: string[];
  match_reasons?: string[];
};

type JobSearchResponse = {
  query: string;
  total_results: number;
  provider: string;
  jobs: JobListing[];
};

const API_BASE = "http://127.0.0.1:8001";

async function getAccessToken(): Promise<string> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error("Your session has expired. Please log in again.");
  }

  return session.access_token;
}

function getJobKey(job: JobListing): string {
  return `${job.provider}:${job.external_id}`;
}

function cleanDescription(description: string | null): string {
  if (!description) return "No description available.";

  return description
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDate(date: string | null): string {
  if (!date) return "Date not available";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date not available";
  }

  return parsedDate.toLocaleDateString();
}

export default function JobHuntingPage() {
  const [searchType, setSearchType] = useState<SearchType>("jobs");

  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("in");
  const [location, setLocation] = useState("");
  const [postedWithin, setPostedWithin] = useState("any");

  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [provider, setProvider] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  // Bookmark state
  const [savedJobKeys, setSavedJobKeys] = useState<Set<string>>(new Set());
  const [savingJobKey, setSavingJobKey] = useState<string | null>(null);
  const [bookmarkMessage, setBookmarkMessage] = useState("");

  // Search jobs
  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (query.trim().length < 2) {
      setError("Please enter at least 2 characters to search.");
      return;
    }

    if (!country.trim()) {
      setError("Please enter a country code.");
      return;
    }

    setLoading(true);
    setError("");
    setBookmarkMessage("");
    setHasSearched(true);
    setJobs([]);
    setSavedJobKeys(new Set());
    setTotalResults(0);
    setProvider("");

    try {
      const accessToken = await getAccessToken();

      let response: Response;

      try {
        response = await fetch(`${API_BASE}/jobs/search`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            query: query.trim(),
            search_type: searchType,
            country: country.trim().toLowerCase(),
            location: location.trim() || null,
            posted_within: postedWithin,
            page: 1,
            results_per_page: 10,
          }),
        });
      } catch (err) {
        if (err instanceof TypeError) {
          throw new Error(
            `Could not connect to the job search backend at ${API_BASE}. Make sure the backend is running and try again.`
          );
        }
        throw err;
      }

      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const detail =
          typeof data === "object" && data !== null && "detail" in data
            ? data.detail
            : null;

        throw new Error(
          typeof detail === "string"
            ? detail
            : `Job search failed with HTTP ${response.status}.`
        );
      }

      if (
        typeof data !== "object" ||
        data === null ||
        !("jobs" in data) ||
        !Array.isArray(data.jobs)
      ) {
        throw new Error("The job search backend returned an invalid response.");
      }

      const result = data as JobSearchResponse;
      const fetchedJobs = result.jobs || [];

      setJobs(fetchedJobs);
      setTotalResults(result.total_results || 0);
      setProvider(result.provider || "JobPilot AI");

      // Load saved-job status for the current user
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setBookmarkMessage(
          "Could not verify your account for saved jobs. Please log in again."
        );
      } else {
        const { data: savedJobs, error: savedError } = await supabase
          .from("saved_jobs")
          .select("provider, external_id")
          .eq("user_id", user.id);

        if (savedError) {
          console.error("Could not load saved jobs:", savedError);
          setBookmarkMessage(
            "Jobs loaded, but saved-job status could not be retrieved."
          );
        } else {
          setSavedJobKeys(
            new Set(
              (savedJobs || []).map(
                (item) => `${item.provider}:${item.external_id}`
              )
            )
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while searching."
      );
    } finally {
      setLoading(false);
    }
  };

  // Save or remove a bookmark
  const handleBookmark = async (job: JobListing) => {
    const key = getJobKey(job);
    const isSaved = savedJobKeys.has(key);

    if (savingJobKey) return;

    setSavingJobKey(key);
    setBookmarkMessage("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please log in again to save jobs.");
      }

      if (isSaved) {
        // Remove saved job
        const { error: deleteError } = await supabase
          .from("saved_jobs")
          .delete()
          .eq("user_id", user.id)
          .eq("provider", job.provider)
          .eq("external_id", job.external_id);

        if (deleteError) {
          throw deleteError;
        }

        setSavedJobKeys((previous) => {
          const updated = new Set(previous);
          updated.delete(key);
          return updated;
        });

        setBookmarkMessage("Job removed from your saved jobs.");
      } else {
        // Insert saved job
        const { error: insertError } = await supabase
          .from("saved_jobs")
          .insert({
            user_id: user.id,
            provider: job.provider,
            external_id: job.external_id,
            title: job.title,
            company: job.company,
            location: job.location,
            description: job.description,
            apply_url: job.apply_url,
            source_url: job.source_url,
            employment_type: job.employment_type,
            category: job.category,
            posted_at: job.posted_at,
          });

        if (insertError) {
          // Handle duplicate bookmark
          if (insertError.code === "23505") {
            setSavedJobKeys((previous) => new Set(previous).add(key));
            setBookmarkMessage("This job is already saved.");
            return;
          }

          throw insertError;
        }

        setSavedJobKeys((previous) => new Set(previous).add(key));
        setBookmarkMessage("Job saved successfully!");
      }
    } catch (err) {
      console.error("Bookmark operation failed:", err);

      setBookmarkMessage(
        err instanceof Error
          ? err.message
          : "Could not update saved job."
      );
    } finally {
      setSavingJobKey(null);
    }
  };

  const isCompanySearch = searchType === "company";

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold text-blue-400">
              Job Hunting
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Discover opportunities from multiple job sources.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/saved-jobs"
              className="rounded-lg border border-emerald-500/40 px-4 py-2 text-sm text-emerald-400 hover:bg-emerald-500/10"
            >
              Saved Jobs
            </Link>

            <Link
              href="/"
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Back to JobPilot AI
            </Link>
          </div>
        </header>

        {/* SEARCH FORM */}
        <section className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:p-7">
          <h2 className="text-xl font-semibold">
            Find your next opportunity
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Search for jobs by role or discover opportunities by company.
          </p>

          {/* SEARCH MODE TOGGLE */}
          <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-slate-950 p-2">
            <button
              type="button"
              onClick={() => {
                setSearchType("jobs");
                setQuery("");
                setError("");
                setBookmarkMessage("");
              }}
              className={`rounded-lg px-4 py-3 text-sm font-semibold transition ${
                searchType === "jobs"
                  ? "bg-blue-600 text-white shadow-lg"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              Search Jobs
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchType("company");
                setQuery("");
                setError("");
                setBookmarkMessage("");
              }}
              className={`rounded-lg px-4 py-3 text-sm font-semibold transition ${
                searchType === "company"
                  ? "bg-blue-600 text-white shadow-lg"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              Search Companies
            </button>
          </div>

          <form onSubmit={handleSearch} className="mt-6 space-y-4">

            {/* SEARCH QUERY */}
            <div>
              <label
                htmlFor="job-query"
                className="mb-2 block text-sm font-medium"
              >
                {isCompanySearch ? "Company name" : "Job title or skills"}
              </label>

              <input
                id="job-query"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  isCompanySearch
                    ? "e.g. Google, Microsoft, Amazon"
                    : "e.g. Machine Learning Engineer, Python"
                }
                minLength={2}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none transition focus:border-blue-500"
              />

              <p className="mt-2 text-xs text-slate-500">
                {isCompanySearch
                  ? "Find job listings matching a company name."
                  : "Find opportunities matching your target role or technical skills."}
              </p>
            </div>

            {/* FILTERS */}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label
                  htmlFor="job-country"
                  className="mb-2 block text-sm font-medium"
                >
                  Country code
                </label>

                <input
                  id="job-country"
                  type="text"
                  value={country}
                  onChange={(event) =>
                    setCountry(event.target.value.toLowerCase())
                  }
                  placeholder="in"
                  maxLength={2}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Current Jooble key supports India (in).
                </p>
              </div>

              <div>
                <label
                  htmlFor="job-location"
                  className="mb-2 block text-sm font-medium"
                >
                  Location
                </label>

                <input
                  id="job-location"
                  type="text"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="e.g. Bengaluru"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="posted-within"
                  className="mb-2 block text-sm font-medium"
                >
                  Posted within
                </label>

                <select
                  id="posted-within"
                  value={postedWithin}
                  onChange={(event) => setPostedWithin(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
                >
                  <option value="any">Any time</option>
                  <option value="24h">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>
              </div>
            </div>

            {/* ERROR */}
            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
                {error}
              </p>
            )}

            {/* SUBMIT */}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
            >
              {loading
                ? "Searching..."
                : isCompanySearch
                  ? "Search Companies"
                  : "Search Jobs"}
            </button>
          </form>
        </section>

        {/* SEARCH RESULTS */}
        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                {isCompanySearch
                  ? "Company Search Results"
                  : "Job Search Results"}
              </h2>

              {hasSearched && !loading && (
                <p className="mt-1 text-sm text-slate-400">
                  {totalResults} matching jobs found
                </p>
              )}
            </div>

            {provider && (
              <span className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400">
                Sources: {provider}
              </span>
            )}
          </div>

          {/* BOOKMARK FEEDBACK */}
          {bookmarkMessage && (
            <p className="mb-4 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-300">
              {bookmarkMessage}
            </p>
          )}

          {/* LOADING */}
          {loading && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center">
              <p className="text-blue-400">
                Searching {isCompanySearch ? "company listings" : "job listings"}...
              </p>

              <p className="mt-2 text-sm text-slate-400">
                Please wait while JobPilot AI collects opportunities.
              </p>
            </div>
          )}

          {/* EMPTY RESULTS */}
          {!loading && hasSearched && jobs.length === 0 && !error && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center">
              <h3 className="font-semibold">
                No matching jobs found
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                Try another {isCompanySearch ? "company name" : "job title or skill"} or location.
              </p>
            </div>
          )}

          {/* INITIAL STATE */}
          {!loading && !hasSearched && (
            <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center">
              <h3 className="font-semibold text-slate-300">
                Your next opportunity starts here
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Search by job title, skills or company name to discover opportunities.
              </p>
            </div>
          )}

          {/* JOB CARDS */}
          <div className="space-y-4">
            {jobs.map((job) => {
              const description = cleanDescription(job.description);
              const jobKey = getJobKey(job);
              const isSaved = savedJobKeys.has(jobKey);
              const isSaving = savingJobKey === jobKey;

              return (
                <article
                  key={jobKey}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-blue-500/50 md:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-blue-300">
                        {job.title}
                      </h3>

                      <p className="mt-1 text-sm text-slate-300">
                        {job.company || "Company not specified"}
                      </p>
                    </div>

                    <span className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-slate-400">
                      {job.provider}
                    </span>
                  </div>

                  {/* JOB METADATA */}
                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                    {job.location && (
                      <span className="rounded-md bg-slate-800 px-3 py-1.5">
                        {job.location}
                      </span>
                    )}

                    {job.employment_type && (
                      <span className="rounded-md bg-slate-800 px-3 py-1.5">
                        {job.employment_type}
                      </span>
                    )}

                    {job.category && (
                      <span className="rounded-md bg-slate-800 px-3 py-1.5">
                        {job.category}
                      </span>
                    )}
                  </div>

{/* PERSONALIZED MATCHING */}
{job.match_score !== undefined && job.match_score !== null ? (
  <div className="mt-5 rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-white">
          Your Job Match
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Based on your career profile
        </p>
      </div>

      <span className={`rounded-lg px-3 py-2 text-lg font-bold ${
        job.match_score >= 75
          ? "bg-emerald-500/10 text-emerald-400"
          : job.match_score >= 50
            ? "bg-yellow-500/10 text-yellow-400"
            : "bg-orange-500/10 text-orange-400"
      }`}>
        {job.match_score}% Match
      </span>
    </div>

    {job.matched_skills && job.matched_skills.length > 0 && (
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-emerald-400">
          Matched Skills
        </p>
        <div className="flex flex-wrap gap-2">
          {job.matched_skills.map((skill, index) => (
            <span
              key={`${skill}-${index}`}
              className="rounded-md bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300"
            >
              ✓ {skill}
            </span>
          ))}
        </div>
      </div>
    )}

    {job.match_reasons && job.match_reasons.length > 0 && (
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-blue-300">
          Why this job matches
        </p>
        <ul className="space-y-1">
          {job.match_reasons.map((reason, index) => (
            <li
              key={index}
              className="text-xs leading-5 text-slate-300"
            >
              • {reason}
            </li>
          ))}
        </ul>
      </div>
    )}

    {job.unmatched_profile_skills &&
      job.unmatched_profile_skills.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-slate-400">
            Your other skills not mentioned in this listing
          </p>
          <div className="flex flex-wrap gap-2">
            {job.unmatched_profile_skills.map((skill, index) => (
              <span
                key={`${skill}-${index}`}
                className="rounded-md bg-slate-800 px-3 py-1.5 text-xs text-slate-400"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
  </div>
) : (
  <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800/40 p-3">
    <p className="text-xs text-slate-400">
      Personalized matching is unavailable. Add more information
      to your career profile to get personalized recommendations.
    </p>
  </div>
)}


                  {/* DESCRIPTION */}
                  <p className="mt-4 text-sm leading-6 text-slate-400">
                    {description.slice(0, 350)}
                    {description.length > 350 ? "..." : ""}
                  </p>

                  {/* FOOTER */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                    <span className="text-xs text-slate-500">
                      Posted: {formatDate(job.posted_at)}
                    </span>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleBookmark(job)}
                        disabled={savingJobKey !== null}
                        className={`rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          isSaved
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                            : "border-slate-600 text-slate-300 hover:border-blue-500 hover:text-blue-400"
                        }`}
                      >
                        {isSaving
                          ? "Updating..."
                          : isSaved
                            ? "✓ Saved"
                            : "☆ Save Job"}
                      </button>

                      {(job.apply_url || job.source_url) && (
                        <a
                          href={job.apply_url || job.source_url || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-700"
                        >
                          View Job →
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* DATA SOURCE NOTE */}
        <footer className="mt-10 border-t border-slate-800 pt-5 text-xs leading-5 text-slate-500">
          Job listings are collected from configured public or authorized
          job sources. Company search returns matching job listings; it
          does not guarantee a complete list of every vacancy at a company.
          Availability and application requirements are determined by the
          original employer.
        </footer>
      </div>
    </main>
  );
}
