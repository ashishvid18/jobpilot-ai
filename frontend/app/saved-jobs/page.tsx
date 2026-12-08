
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

type SavedJob = {
  id: string;
  user_id: string;
  provider: string;
  external_id: string;
  title: string;
  company: string | null;
  location: string | null;
  description: string | null;
  apply_url: string | null;
  source_url: string | null;
  employment_type: string | null;
  category: string | null;
  posted_at: string | null;
  saved_at: string;
};

type TrackedStatus =
  | "saved"
  | "applied"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

const trackedStatusLabels: Record<TrackedStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

function formatDate(date: string | null): string {
  if (!date) return "Not available";
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime())
    ? "Not available"
    : parsedDate.toLocaleDateString();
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

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

function getErrorCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return null;
}

export default function SavedJobsPage() {
  const [jobs, setJobs] = useState<SavedJob[]>([]);
  const [trackedStatuses, setTrackedStatuses] = useState<
    Record<string, TrackedStatus>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trackerError, setTrackerError] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [trackingKey, setTrackingKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const getJobKey = (job: SavedJob) =>
    `${job.provider}:${job.external_id}`;

  const loadSavedJobs = useCallback(() => {
    void supabase.auth
      .getUser()
      .then(({ data: { user }, error: userError }) => {
        if (userError || !user) {
          throw new Error("Please log in to view your saved jobs.");
        }

        return Promise.all([
          supabase
            .from("saved_jobs")
            .select("*")
            .eq("user_id", user.id)
            .order("saved_at", { ascending: false }),

          supabase
            .from("job_applications")
            .select("provider, external_id, status")
            .eq("user_id", user.id),
        ]);
      })
      .then(([savedResult, applicationResult]) => {
        if (savedResult.error) {
          if (
            getErrorCode(savedResult.error) === "PGRST205" ||
            getErrorCode(savedResult.error) === "42P01"
          ) {
            throw new Error(
              `The saved_jobs table is missing in Supabase. Apply the saved-jobs migration, then try again. Details: ${getErrorMessage(
                savedResult.error,
                "Table not found."
              )}`
            );
          }
          throw new Error(
            `Could not load saved jobs: ${getErrorMessage(
              savedResult.error,
              "Unknown Supabase error."
            )}`
          );
        }

        setJobs((savedResult.data || []) as SavedJob[]);

        if (applicationResult.error) {
          setTrackedStatuses({});
          setTrackerError(
            `Saved jobs loaded, but tracker statuses could not be loaded. Check that the job_applications migration and Supabase policies are applied. Details: ${getErrorMessage(
              applicationResult.error,
              "Unknown tracker error."
            )}`
          );
        } else {
          setTrackedStatuses(
            Object.fromEntries(
              (applicationResult.data || []).map((item) => [
                `${item.provider}:${item.external_id}`,
                item.status as TrackedStatus,
              ])
            )
          );
          setTrackerError("");
        }

        setError("");
      })
      .catch((err: unknown) => {
        setError(getErrorMessage(err, "Could not load your saved jobs."));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadSavedJobs();
  }, [loadSavedJobs]);

  const handleTrackApplication = async (job: SavedJob) => {
    const key = getJobKey(job);

    if (trackedStatuses[key]) {
      setMessage("This job is already in your application tracker.");
      return;
    }

    setTrackingKey(key);
    setMessage("");
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please log in again to track applications.");
      }

      const { error: insertError } = await supabase
        .from("job_applications")
        .insert({
          user_id: user.id,
          provider: job.provider,
          external_id: job.external_id,
          title: job.title,
          company: job.company,
          location: job.location,
          apply_url: job.apply_url,
          source_url: job.source_url,
          status: "saved",
          applied_at: null,
        });

      if (insertError) {
        if (insertError.code === "23505") {
          setTrackedStatuses((previous) => ({
            ...previous,
            [key]: previous[key] ?? "saved",
          }));
          setMessage("This job is already being tracked.");
          return;
        }
        throw insertError;
      }

      setTrackedStatuses((previous) => ({
        ...previous,
        [key]: "saved",
      }));
      setMessage(
        "Job added to your application tracker with status Saved."
      );
    } catch (err) {
      setError(getErrorMessage(err, "Could not add this job to your tracker."));
    } finally {
      setTrackingKey(null);
    }
  };

  const handleRemove = async (job: SavedJob) => {
    setRemovingId(job.id);
    setMessage("");
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please log in again.");
      }

      const { error: deleteError } = await supabase
        .from("saved_jobs")
        .delete()
        .eq("id", job.id)
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      setJobs((previous) =>
        previous.filter((item) => item.id !== job.id)
      );

      setMessage("Job removed from your saved list.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove this job."));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">
        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold text-emerald-400">
              Saved Jobs
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              All your bookmarked opportunities in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/applications"
              className="rounded-lg border border-emerald-500/40 px-4 py-2 text-sm text-emerald-400 hover:bg-emerald-500/10"
            >
              Application Tracker
            </Link>

            <Link
              href="/jobs"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-700"
            >
              Find More Jobs
            </Link>

            <Link
              href="/"
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Back to JobPilot AI
            </Link>
          </div>
        </header>

        {/* SUMMARY */}
        {!loading && !error && (
          <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="text-sm text-slate-400">
              Total saved opportunities
            </p>
            <p className="mt-1 text-3xl font-bold text-emerald-400">
              {jobs.length}
            </p>
          </div>
        )}

        {/* MESSAGES */}
        {message && (
          <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400"
          >
            {error}
            <button
              onClick={() => {
                setLoading(true);
                setError("");
                setTrackerError("");
                loadSavedJobs();
              }}
              className="ml-3 underline hover:text-white"
            >
              Try again
            </button>
          </div>
        )}

        {trackerError && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300"
          >
            {trackerError}
          </div>
        )}

        {/* LOADING */}
        {loading && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center">
            <p className="text-blue-400">Loading your saved jobs...</p>
          </div>
        )}

        {/* EMPTY STATE */}
        {!loading && !error && jobs.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
            <div className="mb-4 text-5xl">🔖</div>
            <h2 className="text-xl font-semibold text-slate-200">
              No saved jobs yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
              Click Save Job when you discover an interesting opportunity.
              Your bookmarks will appear here.
            </p>
            <Link
              href="/jobs"
              className="mt-6 inline-block rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold hover:bg-blue-700"
            >
              Explore Jobs
            </Link>
          </div>
        )}

        {/* SAVED JOB CARDS */}
        {!loading && !error && jobs.length > 0 && (
          <section className="space-y-4">
            {jobs.map((job) => {
              const description = cleanDescription(job.description);
              const key = getJobKey(job);
              const trackedStatus = trackedStatuses[key];
              const isTracked = Boolean(trackedStatus);

              return (
                <article
                  key={job.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/40 md:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-blue-300">
                        {job.title}
                      </h2>
                      <p className="mt-1 text-sm text-slate-300">
                        {job.company || "Company not specified"}
                      </p>
                    </div>

                    <span className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-400">
                      {job.provider}
                    </span>
                    <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                      Bookmarked
                    </span>
                    {trackedStatus && (
                      <span className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs text-blue-300">
                        Tracker: {trackedStatusLabels[trackedStatus]}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                    {job.location && (
                      <span className="rounded-md bg-slate-800 px-3 py-1.5">
                        📍 {job.location}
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

                  <p className="mt-4 text-sm leading-6 text-slate-400">
                    {description.slice(0, 400)}
                    {description.length > 400 ? "..." : ""}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-5 text-xs text-slate-500">
                    <span>Saved: {formatDate(job.saved_at)}</span>
                    <span>Posted: {formatDate(job.posted_at)}</span>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-4">
                    <button
                      type="button"
                      onClick={() => handleTrackApplication(job)}
                      disabled={trackingKey !== null || isTracked}
                      className={`rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        isTracked
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                          : "border-blue-500/40 text-blue-300 hover:bg-blue-500/10"
                      }`}
                    >
                      {trackingKey === key
                        ? "Adding..."
                        : trackedStatus
                          ? `✓ Tracker: ${trackedStatusLabels[trackedStatus]}`
                          : "＋ Add to Tracker"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemove(job)}
                      disabled={removingId !== null}
                      className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                    >
                      {removingId === job.id
                        ? "Removing..."
                        : "Remove Saved Job"}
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
                </article>
              );
            })}
          </section>
        )}

        <footer className="mt-10 border-t border-slate-800 pt-5 text-xs text-slate-500">
          Your saved jobs are private to your account. Tracking a job here
          records it in your personal application tracker; it does not submit
          an application to the employer.
        </footer>
      </div>
    </main>
  );
}
