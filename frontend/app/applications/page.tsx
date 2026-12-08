
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

type ApplicationStatus =
  | "saved"
  | "applied"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

type Application = {
  id: string;
  user_id: string;
  provider: string;
  external_id: string;
  title: string;
  company: string | null;
  location: string | null;
  apply_url: string | null;
  source_url: string | null;
  status: ApplicationStatus;
  applied_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

const STATUS_OPTIONS: {
  value: ApplicationStatus;
  label: string;
}[] = [
  { value: "saved", label: "Saved" },
  { value: "applied", label: "Applied" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer Received" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
];

function formatDate(date: string | null): string {
  if (!date) return "Not available";
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime())
    ? "Not available"
    : parsedDate.toLocaleDateString();
}

function statusStyle(status: ApplicationStatus): string {
  switch (status) {
    case "saved":
      return "border-slate-500/40 bg-slate-500/10 text-slate-300";
    case "applied":
      return "border-blue-500/40 bg-blue-500/10 text-blue-400";
    case "interview":
      return "border-amber-500/40 bg-amber-500/10 text-amber-400";
    case "rejected":
      return "border-red-500/40 bg-red-500/10 text-red-400";
    case "offer":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-400";
    case "withdrawn":
      return "border-slate-500/40 bg-slate-500/10 text-slate-400";
  }
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  const loadApplications = useCallback(() => {
    void supabase.auth
      .getUser()
      .then(({ data: { user }, error: userError }) => {
        if (userError || !user) {
          throw new Error("Please log in to view your applications.");
        }

        return supabase
          .from("job_applications")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });
      })
      .then(({ data, error: fetchError }) => {
        if (fetchError) throw fetchError;

        const rows = (data || []) as Application[];
        setApplications(rows);

        const notes: Record<string, string> = {};
        rows.forEach((application) => {
          notes[application.id] = application.notes || "";
        });
        setDraftNotes(notes);
        setError("");
      })
      .catch((err: unknown) => {
        console.error("Application loading error:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your applications."
        );
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const updateApplication = async (
    application: Application,
    changes: Partial<
      Pick<Application, "status" | "notes">
    >
  ) => {
    setSavingId(application.id);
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

      const updates: Partial<
        Pick<Application, "status" | "notes" | "applied_at">
      > & { updated_at: string } = {
        ...changes,
        updated_at: new Date().toISOString(),
      };
      if (changes.status === "applied" && !application.applied_at) {
        updates.applied_at = new Date().toISOString();
      }

      const { data, error: updateError } = await supabase
        .from("job_applications")
        .update(updates)
        .eq("id", application.id)
        .eq("user_id", user.id)
        .select()
        .single();

      if (updateError) throw updateError;

      const updated = data as Application;

      setApplications((previous) =>
        previous.map((item) =>
          item.id === application.id ? updated : item
        )
      );

      if (changes.notes !== undefined) {
        setDraftNotes((previous) => ({
          ...previous,
          [application.id]: updated.notes || "",
        }));
      }

      setMessage(
        changes.status !== undefined
          ? "Application status updated successfully."
          : "Application notes saved successfully."
      );
    } catch (err) {
      console.error("Application update error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not update this application."
      );
    } finally {
      setSavingId(null);
    }
  };

  const deleteApplication = async (application: Application) => {
    const confirmed = window.confirm(
      `Remove "${application.title}" from your application tracker?`
    );

    if (!confirmed) return;

    setDeletingId(application.id);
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
        .from("job_applications")
        .delete()
        .eq("id", application.id)
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      setApplications((previous) =>
        previous.filter((item) => item.id !== application.id)
      );

      setDraftNotes((previous) => {
        const updated = { ...previous };
        delete updated[application.id];
        return updated;
      });

      setMessage("Application removed from your tracker.");
    } catch (err) {
      console.error("Application delete error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not remove this application."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const filteredApplications =
    filter === "all"
      ? applications
      : applications.filter((item) => item.status === filter);

  const countByStatus = (status: ApplicationStatus) =>
    applications.filter((item) => item.status === status).length;

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">
        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold text-blue-400">
              Application Tracker
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Manage and monitor your job application journey.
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
              href="/jobs"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-700"
            >
              Find Jobs
            </Link>

            <Link
              href="/"
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Home
            </Link>
          </div>
        </header>

        {/* SUMMARY CARDS */}
        {!loading && !error && (
          <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-xs text-slate-400">Total</p>
              <p className="mt-2 text-2xl font-bold">
                {applications.length}
              </p>
            </div>

            {STATUS_OPTIONS.map((status) => (
              <div
                key={status.value}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <p className="text-xs text-slate-400">
                  {status.label}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {countByStatus(status.value)}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* MESSAGES */}
        {message && (
          <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
            {error}
            <button
              onClick={() => {
                setLoading(true);
                setError("");
                loadApplications();
              }}
              className="ml-3 underline hover:text-white"
            >
              Try again
            </button>
          </div>
        )}

        {/* FILTER */}
        {!loading && !error && applications.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Your Applications
            </h2>

            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as "all" | ApplicationStatus)
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm outline-none focus:border-blue-500"
            >
              <option value="all">All Applications</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* LOADING */}
        {loading && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center">
            <p className="text-blue-400">
              Loading your applications...
            </p>
          </div>
        )}

        {/* EMPTY STATE */}
        {!loading && !error && applications.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
            <div className="mb-4 text-5xl">📋</div>
            <h2 className="text-xl font-semibold">
              No applications tracked yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
              Visit Saved Jobs and add an opportunity to your tracker.
              It will start with the Saved status.
            </p>
            <Link
              href="/saved-jobs"
              className="mt-6 inline-block rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold hover:bg-blue-700"
            >
              Go to Saved Jobs
            </Link>
          </div>
        )}

        {/* FILTER EMPTY STATE */}
        {!loading &&
          !error &&
          applications.length > 0 &&
          filteredApplications.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-slate-400">
              No applications found for this status.
            </div>
          )}

        {/* APPLICATION CARDS */}
        {!loading && !error && filteredApplications.length > 0 && (
          <section className="space-y-5">
            {filteredApplications.map((application) => (
              <article
                key={application.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:p-6"
              >
                {/* JOB HEADER */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-blue-300">
                      {application.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-300">
                      {application.company || "Company not specified"}
                    </p>
                    {application.location && (
                      <p className="mt-1 text-xs text-slate-500">
                        📍 {application.location}
                      </p>
                    )}
                  </div>

                  <span
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${statusStyle(application.status)}`}
                  >
                    {STATUS_OPTIONS.find(
                      (item) => item.value === application.status
                    )?.label || application.status}
                  </span>
                </div>

                {/* APPLICATION DATE */}
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                  <span>Tracked: {formatDate(application.created_at)}</span>
                  {application.applied_at && (
                    <span>Applied: {formatDate(application.applied_at)}</span>
                  )}
                </div>

                {/* STATUS UPDATE */}
                <div className="mt-5 grid gap-3 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`status-${application.id}`}
                      className="mb-2 block text-sm font-medium text-slate-300"
                    >
                      Update application status
                    </label>

                    <select
                      id={`status-${application.id}`}
                      value={application.status}
                      disabled={savingId === application.id}
                      onChange={(event) =>
                        updateApplication(application, {
                          status: event.target.value as ApplicationStatus,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
                    >
                      {STATUS_OPTIONS.map((status) => (
                        <option
                          key={status.value}
                          value={status.value}
                        >
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    {(application.apply_url || application.source_url) && (
                      <a
                        href={application.apply_url || application.source_url || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium hover:bg-blue-700"
                      >
                        View Job →
                      </a>
                    )}
                  </div>
                </div>

                {/* NOTES */}
                <div className="mt-5">
                  <label
                    htmlFor={`notes-${application.id}`}
                    className="mb-2 block text-sm font-medium text-slate-300"
                  >
                    Application notes
                  </label>

                  <textarea
                    id={`notes-${application.id}`}
                    rows={3}
                    value={draftNotes[application.id] ?? ""}
                    onChange={(event) =>
                      setDraftNotes((previous) => ({
                        ...previous,
                        [application.id]: event.target.value,
                      }))
                    }
                    placeholder="Add recruiter details, interview dates, feedback, follow-up reminders..."
                    className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />

                  <div className="mt-3 flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateApplication(application, {
                          notes: draftNotes[application.id] ?? "",
                        })
                      }
                      disabled={savingId !== null}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      {savingId === application.id
                        ? "Saving..."
                        : "Save Notes"}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteApplication(application)}
                      disabled={deletingId !== null}
                      className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      {deletingId === application.id
                        ? "Removing..."
                        : "Remove Application"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
