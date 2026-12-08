"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

type ResumeAnalysis = {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  professional_summary: string | null;
  skills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
  achievements: string[];
  links: string[];
  missing_or_unclear: string[];
};

type GeneratedResumeContent = {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  target_role: string;
  professional_summary: string | null;
  skills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
  achievements: string[];
  missing_information: string[];
  template: string;
};

type ResumeTailoringReport = {
  matched_keywords: string[];
  user_confirmed_keywords: string[];
  missing_or_unverified_keywords: string[];
  tailoring_notes: string[];
  factuality_warnings: string[];
};

type JobMatchSkill = {
  skill: string;
  category: "required" | "preferred";
  status: "matched" | "partial" | "missing" | "not_stated";
  resume_evidence: string;
  explanation: string;
};

type JobMatchResult = {
  resume_id: string;
  resume_title: string;
  target_role: string;
  score: number;
  score_breakdown: {
    required_skills: number;
    experience: number;
    education: number;
    preferred_skills: number;
  };
  required_skills: JobMatchSkill[];
  preferred_skills: JobMatchSkill[];
  experience_rating: number;
  experience_assessment: string;
  education_rating: number;
  education_assessment: string;
  strengths: string[];
  gaps: string[];
  recommendations: string[];
  caveats: string[];
  scoring_note: string;
};

type BuilderChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type ResumeVersion = {
  id: string;
  version_number: number;
  target_role: string;
  change_summary: string | null;
  created_at: string;
  content: GeneratedResumeContent;
};

type ResumeItem = {
  id: string;
  title: string;
  source_type: "uploaded" | "generated";
  original_filename: string | null;
  mime_type: string | null;
  created_at: string;
};

const API_BASE = "http://127.0.0.1:8001";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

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

function getResumeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return `Could not reach the resume backend at ${API_BASE}. Confirm it is running on port 8001 and reload this page.`;
  }

  return error instanceof Error ? error.message : fallback;
}

export default function ResumesPage() {
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [analyzingResumeId, setAnalyzingResumeId] = useState<string | null>(null);
  const [analysisByResume, setAnalysisByResume] = useState<Record<string, ResumeAnalysis>>({});
  const [approvingResumeId, setApprovingResumeId] = useState<string | null>(null);
  const [approvedResumeIds, setApprovedResumeIds] = useState<string[]>([]);
  const [targetRole, setTargetRole] = useState("");
  const [tailoringResumeId, setTailoringResumeId] = useState("");
  const [tailoringRole, setTailoringRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [userConfirmedSkills, setUserConfirmedSkills] = useState("");
  const [tailoringTemplate, setTailoringTemplate] = useState("ats_classic");
  const [tailoring, setTailoring] = useState(false);
  const [tailoringReport, setTailoringReport] = useState<ResumeTailoringReport | null>(null);
  const [matchResumeId, setMatchResumeId] = useState("");
  const [matchRole, setMatchRole] = useState("");
  const [matchJobDescription, setMatchJobDescription] = useState("");
  const [analyzingMatch, setAnalyzingMatch] = useState(false);
  const [jobMatchResult, setJobMatchResult] = useState<JobMatchResult | null>(null);
  const [additionalDetails, setAdditionalDetails] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("ats_classic");
  const [generatingResume, setGeneratingResume] = useState(false);
  const [builderMessages, setBuilderMessages] = useState<BuilderChatMessage[]>([]);
  const [builderInput, setBuilderInput] = useState("");
  const [builderSending, setBuilderSending] = useState(false);
  const [builderReady, setBuilderReady] = useState(false);
  const [savingEditedVersion, setSavingEditedVersion] = useState(false);
  const [resumeVersions, setResumeVersions] = useState<ResumeVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null);
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);
  const [generatedDraft, setGeneratedDraft] = useState<{
    resume_id: string;
    version_id: string;
    title: string;
    content: GeneratedResumeContent;
  } | null>(null);

  const loadResumes = useCallback(async () => {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE}/resumes`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.detail || "Could not load your resumes.");
    }

    setResumes(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          window.location.replace("/auth");
          return;
        }

        await loadResumes();
      } catch (error) {
        if (active) {
          setErrorMessage(getResumeErrorMessage(error, "Could not load your resumes."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();
    return () => {
      active = false;
    };
  }, [loadResumes]);

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!selectedFile) {
      setErrorMessage("Choose a PDF or DOCX file first.");
      return;
    }

    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(selectedFile.type)) {
      setErrorMessage("Only PDF and DOCX files are supported.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setErrorMessage("The maximum file size is 10 MB.");
      return;
    }

    setUploading(true);

    try {
      const token = await getAccessToken();
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (title.trim()) formData.append("title", title.trim());

      const response = await fetch(`${API_BASE}/resumes/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Resume upload failed.");
      }

      setSuccessMessage(
        `Uploaded successfully. Extracted ${data.extracted_text_length} characters of text.`
      );
      setSelectedFile(null);
      setTitle("");
      const input = document.getElementById("resume-file") as HTMLInputElement | null;
      if (input) input.value = "";
      await loadResumes();
    } catch (error) {
      setErrorMessage(getResumeErrorMessage(error, "Something went wrong during upload."));
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyze = async (resumeId: string) => {
    setErrorMessage("");
    setSuccessMessage("");
    setAnalyzingResumeId(resumeId);

    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/${resumeId}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Resume analysis failed.");
      }

      setAnalysisByResume((previous) => ({ ...previous, [resumeId]: data }));
      setSuccessMessage("AI analysis completed. Please review the extracted information below.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong during analysis."
      );
    } finally {
      setAnalyzingResumeId(null);
    }
  };

  const updateAnalysisField = (
    resumeId: string,
    field: keyof ResumeAnalysis,
    value: string
  ) => {
    setAnalysisByResume((previous) => {
      const current = previous[resumeId];
      if (!current) return previous;

      const isListField = [
        "skills", "education", "experience", "projects",
        "certifications", "achievements", "links", "missing_or_unclear",
      ].includes(field);

      return {
        ...previous,
        [resumeId]: {
          ...current,
          [field]: isListField
            ? value.split("\\n").map((item) => item.trim()).filter(Boolean)
            : value || null,
        },
      };
    });
    setApprovedResumeIds((previous) => previous.filter((id) => id !== resumeId));
  };

  const handleBuilderChatSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = builderInput.trim();

    if (targetRole.trim().length < 2) {
      setErrorMessage("Enter your target role before starting the conversation.");
      return;
    }
    if (!message || builderSending) return;

    setErrorMessage("");
    setSuccessMessage("");
    const nextMessages: BuilderChatMessage[] = [
      ...builderMessages,
      { role: "user", content: message },
    ];
    setBuilderMessages(nextMessages);
    setBuilderInput("");
    setBuilderSending(true);

    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/builder-chat`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target_role: targetRole.trim(),
          messages: nextMessages,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "The resume assistant could not respond.");
      }

      setBuilderMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.assistant_message },
      ]);
      setBuilderReady(Boolean(data.ready_to_generate));
    } catch (error) {
      setBuilderMessages((previous) => previous.slice(0, -1));
      setBuilderInput(message);
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong in the resume conversation."
      );
    } finally {
      setBuilderSending(false);
    }
  };

  const loadResumeVersions = useCallback(async (resumeId: string) => {
    setLoadingVersions(true);
    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/${resumeId}/versions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.detail || "Could not load version history.");
      setResumeVersions(Array.isArray(data) ? data : []);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not load version history.");
    } finally {
      setLoadingVersions(false);
    }
  }, []);

  const updateGeneratedDraft = (
    field: keyof GeneratedResumeContent,
    value: string
  ) => {
    setGeneratedDraft((previous) => {
      if (!previous) return previous;
      const listFields = [
        "skills", "education", "experience", "projects",
        "certifications", "achievements", "missing_information",
      ];
      return {
        ...previous,
        content: {
          ...previous.content,
          [field]: listFields.includes(field)
            ? value.split("\\n").map((item) => item.trim()).filter(Boolean)
            : value || null,
        },
      };
    });
  };

  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(null);

  const handleExportResume = async (format: "pdf" | "docx") => {
    if (!generatedDraft) return;
    setExportingFormat(format);
    setErrorMessage("");
    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_BASE}/resumes/${generatedDraft.resume_id}/export?format=${format}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.detail || `Could not export ${format.toUpperCase()} file.`);
      }
      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${(generatedDraft.content.target_role || "Resume").replace(/[^a-z0-9_-]+/gi, "_")}_JobPilot.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
      setSuccessMessage(`Your ${format.toUpperCase()} resume has been exported.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Resume export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSaveEditedVersion = async () => {
    if (!generatedDraft) return;
    setSavingEditedVersion(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_BASE}/resumes/${generatedDraft.resume_id}/versions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(generatedDraft.content),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Could not save your edited resume.");
      }
      setSuccessMessage(data.message || "Your edited resume version has been saved.");
      await loadResumes();
      await loadResumeVersions(generatedDraft.resume_id);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not save the edited resume.");
    } finally {
      setSavingEditedVersion(false);
    }
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!generatedDraft) return;
    const confirmed = window.confirm(
      `Restore version ${versionNumber}? This will create a new version and keep all existing versions.`
    );
    if (!confirmed) return;

    setRestoringVersion(versionNumber);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_BASE}/resumes/${generatedDraft.resume_id}/versions/${versionNumber}/restore`,
        { method: "POST", headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data?.detail || "Could not restore this version.");
      setGeneratedDraft((previous) => previous ? { ...previous, content: data.content } : previous);
      setSuccessMessage(data.message || `Version ${versionNumber} restored as a new version.`);
      await loadResumeVersions(generatedDraft.resume_id);
      await loadResumes();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not restore this version.");
    } finally {
      setRestoringVersion(null);
    }
  };

  const handleTailorResume = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setTailoringReport(null);

    if (!tailoringResumeId) {
      setErrorMessage("Please select a source resume.");
      return;
    }
    if (tailoringRole.trim().length < 2) {
      setErrorMessage("Please enter the target role.");
      return;
    }
    if (jobDescription.trim().length < 100) {
      setErrorMessage("Please paste a fuller job description (at least 100 characters).");
      return;
    }

    setTailoring(true);
    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/${tailoringResumeId}/tailor`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target_role: tailoringRole.trim(),
          job_description: jobDescription.trim(),
          template: tailoringTemplate,
          user_confirmed_skills: userConfirmedSkills
            .split(/[,\\n]/)
            .map((skill) => skill.trim())
            .filter(Boolean),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.detail || "Resume tailoring failed.");

      setGeneratedDraft(data);
      setTailoringReport(data.report ?? null);
      setSuccessMessage(data.message || "Your tailored resume has been created.");
      await loadResumes();
      await loadResumeVersions(data.resume_id);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not tailor your resume.");
    } finally {
      setTailoring(false);
    }
  };

  const handleAnalyzeJobMatch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setJobMatchResult(null);

    if (!matchResumeId) {
      setErrorMessage("Please select a resume for the job match analysis.");
      return;
    }
    if (matchRole.trim().length < 2) {
      setErrorMessage("Please enter the target job title.");
      return;
    }
    if (matchJobDescription.trim().length < 100) {
      setErrorMessage("Please paste a fuller job description (at least 100 characters).");
      return;
    }

    setAnalyzingMatch(true);
    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/${matchResumeId}/match`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target_role: matchRole.trim(),
          job_description: matchJobDescription.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Job match analysis failed.");
      }
      setJobMatchResult(data);
      setSuccessMessage("Job match analysis completed. Review the evidence and recommendations below.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not analyze this job match.");
    } finally {
      setAnalyzingMatch(false);
    }
  };

  const handleBuildResume = async () => {
    setErrorMessage("");
    setSuccessMessage("");
    setGeneratedDraft(null);
    setResumeVersions([]);

    if (targetRole.trim().length < 2) {
      setErrorMessage("Please enter the role you want to target.");
      return;
    }

    setGeneratingResume(true);
    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/build`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target_role: targetRole.trim(),
          additional_details: [
            additionalDetails.trim(),
            builderMessages.map((item) => `${item.role.toUpperCase()}: ${item.content}`).join("\\n"),
          ].filter(Boolean).join("\\n\\n"),
          template: selectedTemplate,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Resume generation failed.");
      }

      setGeneratedDraft(data);
      setSuccessMessage("Your resume draft has been generated and saved. Review it below.");
      await loadResumes();
      await loadResumeVersions(data.resume_id);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while building your resume."
      );
    } finally {
      setGeneratingResume(false);
    }
  };

  const handleApprove = async (resumeId: string) => {
    const reviewed = analysisByResume[resumeId];
    if (!reviewed) return;

    setErrorMessage("");
    setSuccessMessage("");
    setApprovingResumeId(resumeId);

    try {
      const token = await getAccessToken();
      const response = await fetch(`${API_BASE}/resumes/${resumeId}/approve`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(reviewed),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "Could not approve resume information.");
      }

      setApprovedResumeIds((previous) =>
        previous.includes(resumeId) ? previous : [...previous, resumeId]
      );
      setSuccessMessage(
        "Your reviewed resume information has been added to your shared career profile."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong while saving your profile."
      );
    } finally {
      setApprovingResumeId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold text-blue-400">Resume Intelligence</h1>
            <p className="mt-1 text-sm text-slate-400">
              Upload and manage your resumes securely.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
          >
            Back to JobPilot AI
          </Link>
        </header>

        <section className="mb-8 rounded-2xl border border-violet-500/30 bg-slate-900/60 p-5 md:p-7">
          <h2 className="text-xl font-semibold text-violet-300">Tailor a resume to a job description</h2>
          <p className="mt-2 text-sm text-slate-400">
            Select one of your resumes and paste a job description. JobPilot AI will align the wording and highlight relevant evidence without adding skills or experience you have not provided.
          </p>
          <form onSubmit={handleTailorResume} className="mt-5 space-y-4">
            <div>
              <label htmlFor="tailoring-source" className="mb-2 block text-sm font-medium">Source resume</label>
              <select
                id="tailoring-source"
                value={tailoringResumeId}
                onChange={(event) => setTailoringResumeId(event.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              >
                <option value="">Choose a resume</option>
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>{resume.title}{resume.source_type === "uploaded" ? " (uploaded)" : " (generated)"}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">Uploaded resumes must be analyzed first. Generated resumes use their latest saved version.</p>
            </div>
            <div>
              <label htmlFor="tailoring-role" className="mb-2 block text-sm font-medium">Target job title</label>
              <input
                id="tailoring-role"
                value={tailoringRole}
                onChange={(event) => setTailoringRole(event.target.value)}
                maxLength={120}
                required
                placeholder="e.g. Junior AI Engineer"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label htmlFor="job-description" className="mb-2 block text-sm font-medium">Job description</label>
              <textarea
                id="job-description"
                value={jobDescription}
                onChange={(event) => setJobDescription(event.target.value)}
                minLength={100}
                maxLength={15000}
                rows={8}
                required
                placeholder="Paste the complete job description, including responsibilities and required skills..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              />
              <p className="mt-1 text-xs text-slate-500">100–15,000 characters. Do not paste passwords, private access tokens, or other secrets.</p>
            </div>
            <div>
              <label htmlFor="user-confirmed-skills" className="mb-2 block text-sm font-medium">
                Skills you genuinely have but haven&apos;t listed in this resume (optional)
              </label>
              <textarea
                id="user-confirmed-skills"
                value={userConfirmedSkills}
                onChange={(event) => setUserConfirmedSkills(event.target.value)}
                maxLength={3000}
                rows={3}
                placeholder="e.g. Docker, Kubernetes, AWS — only include skills you can confidently discuss in an interview."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              />
              <p className="mt-1 text-xs text-slate-500">
                JobPilot AI will label these as user-confirmed, not independently verified. It will not invent experience or projects for them.
              </p>
            </div>
            <div>
              <label htmlFor="tailoring-template" className="mb-2 block text-sm font-medium">Output template</label>
              <select
                id="tailoring-template"
                value={tailoringTemplate}
                onChange={(event) => setTailoringTemplate(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              >
                <option value="ats_classic">ATS Classic</option>
                <option value="modern_professional">Modern Professional</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <button type="submit" disabled={tailoring || resumes.length === 0} className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">
              {tailoring ? "Tailoring your resume..." : "Tailor resume for this job"}
            </button>
          </form>
          {tailoringReport && (
            <div className="mt-6 space-y-4 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <h3 className="font-semibold text-violet-300">Job match & tailoring report</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="text-sm font-semibold text-emerald-300">Supported matching keywords</h4>
                  {tailoringReport.matched_keywords.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">{tailoringReport.matched_keywords.map((item, i) => <li key={`match-${i}`}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No clearly supported matches identified.</p>}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-sky-300">Skills you confirmed</h4>
                  {tailoringReport.user_confirmed_keywords?.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">{tailoringReport.user_confirmed_keywords.map((item, i) => <li key={`confirmed-${i}`}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No additional skills were self-confirmed.</p>}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-amber-300">Missing or unverified</h4>
                  {tailoringReport.missing_or_unverified_keywords.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">{tailoringReport.missing_or_unverified_keywords.map((item, i) => <li key={`missing-${i}`}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No missing keywords flagged.</p>}
                </div>
              </div>
              {tailoringReport.tailoring_notes.length > 0 && <div><h4 className="text-sm font-semibold text-slate-200">What changed</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">{tailoringReport.tailoring_notes.map((item, i) => <li key={`note-${i}`}>{item}</li>)}</ul></div>}
              {tailoringReport.factuality_warnings.length > 0 && <div><h4 className="text-sm font-semibold text-amber-300">Please verify</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">{tailoringReport.factuality_warnings.map((item, i) => <li key={`warning-${i}`}>{item}</li>)}</ul></div>}
              <p className="text-xs text-slate-500">This report is an AI-assisted review, not a guaranteed ATS score. Review the tailored draft before applying.</p>
            </div>
          )}
        </section>

        <section className="mb-8 rounded-2xl border border-emerald-500/30 bg-slate-900/60 p-5 md:p-7">
          <h2 className="text-xl font-semibold text-emerald-300">AI Job Match Analyzer</h2>
          <p className="mt-2 text-sm text-slate-400">
            Compare your resume with a job description. The score is based on visible resume evidence and is an estimate, not a hiring decision.
          </p>
          <form onSubmit={handleAnalyzeJobMatch} className="mt-5 space-y-4">
            <div>
              <label htmlFor="match-source" className="mb-2 block text-sm font-medium">Resume to analyze</label>
              <select
                id="match-source"
                value={matchResumeId}
                onChange={(event) => setMatchResumeId(event.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-emerald-500"
              >
                <option value="">Choose a resume</option>
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.title}{resume.source_type === "uploaded" ? " (uploaded)" : " (generated)"}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">Analyze uploaded resumes first. Generated resumes use their latest saved version.</p>
            </div>
            <div>
              <label htmlFor="match-role" className="mb-2 block text-sm font-medium">Target job title</label>
              <input
                id="match-role"
                value={matchRole}
                onChange={(event) => setMatchRole(event.target.value)}
                maxLength={120}
                required
                placeholder="e.g. AI Engineer"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="match-description" className="mb-2 block text-sm font-medium">Job description</label>
              <textarea
                id="match-description"
                value={matchJobDescription}
                onChange={(event) => setMatchJobDescription(event.target.value)}
                minLength={100}
                maxLength={15000}
                rows={7}
                required
                placeholder="Paste the job description, including required skills, responsibilities and qualifications..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-xs text-slate-500">100–15,000 characters.</p>
            </div>
            <button
              type="submit"
              disabled={analyzingMatch || resumes.length === 0}
              className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzingMatch ? "Analyzing job match..." : "Analyze job match"}
            </button>
          </form>

          {jobMatchResult && (
            <div className="mt-6 space-y-5 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-white">{jobMatchResult.target_role}</h3>
                  <p className="text-xs text-slate-400">Compared with {jobMatchResult.resume_title}</p>
                </div>
                <div className="text-center">
                  <div className="text-4xl font-bold text-emerald-300">{jobMatchResult.score}%</div>
                  <p className="text-xs text-slate-400">Evidence-based match estimate</p>
                </div>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${jobMatchResult.score}%` }} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {([
                  ["Required skills", jobMatchResult.score_breakdown.required_skills, 50],
                  ["Experience", jobMatchResult.score_breakdown.experience, 25],
                  ["Education", jobMatchResult.score_breakdown.education, 15],
                  ["Preferred skills", jobMatchResult.score_breakdown.preferred_skills, 10],
                ] as [string, number, number][]).map(([label, score, maximum]) => (
                  <div key={label} className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-xs text-slate-400">{label}</p>
                    <p className="mt-1 text-lg font-semibold">{score} <span className="text-xs font-normal text-slate-500">/ {maximum}</span></p>
                  </div>
                ))}
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                {([
                  ["Required skills", jobMatchResult.required_skills],
                  ["Preferred skills", jobMatchResult.preferred_skills],
                ] as [string, JobMatchSkill[]][]).map(([heading, items]) => (
                  <div key={heading}>
                    <h4 className="mb-2 font-semibold text-slate-200">{heading}</h4>
                    {items.length ? (
                      <ul className="space-y-3">
                        {items.map((item, index) => (
                          <li key={`${heading}-${index}`} className="rounded-lg border border-slate-800 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium">{item.skill}</span>
                              <span className={`rounded-full px-2 py-1 text-xs ${
                                item.status === "matched" ? "bg-emerald-500/15 text-emerald-300" :
                                item.status === "partial" ? "bg-amber-500/15 text-amber-300" :
                                "bg-slate-700 text-slate-300"
                              }`}>{item.status.replace("_", " ")}</span>
                            </div>
                            {item.resume_evidence && <p className="mt-2 text-xs text-slate-400">Resume evidence: {item.resume_evidence}</p>}
                            {item.explanation && <p className="mt-1 text-xs text-slate-500">{item.explanation}</p>}
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-sm text-slate-500">No items identified.</p>}
                  </div>
                ))}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 p-3">
                  <h4 className="font-semibold text-slate-200">Experience assessment ({jobMatchResult.experience_rating}/5)</h4>
                  <p className="mt-2 text-sm text-slate-400">{jobMatchResult.experience_assessment}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-3">
                  <h4 className="font-semibold text-slate-200">Education assessment ({jobMatchResult.education_rating}/5)</h4>
                  <p className="mt-2 text-sm text-slate-400">{jobMatchResult.education_assessment}</p>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="font-semibold text-emerald-300">Your strengths</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                    {jobMatchResult.strengths.map((item, i) => <li key={`strength-${i}`}>{item}</li>)}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-amber-300">Potential gaps</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                    {jobMatchResult.gaps.map((item, i) => <li key={`gap-${i}`}>{item}</li>)}
                  </ul>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-blue-300">Recommended next steps</h4>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                  {jobMatchResult.recommendations.map((item, i) => <li key={`recommendation-${i}`}>{item}</li>)}
                </ul>
              </div>
              {jobMatchResult.caveats.length > 0 && (
                <div>
                  <h4 className="font-semibold text-amber-300">Please note</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">
                    {jobMatchResult.caveats.map((item, i) => <li key={`caveat-${i}`}>{item}</li>)}
                  </ul>
                </div>
              )}
              <p className="text-xs text-slate-500">{jobMatchResult.scoring_note}</p>
            </div>
          )}
        </section>

        <section className="mb-8 rounded-2xl border border-blue-500/30 bg-slate-900/60 p-5 md:p-7">
          <h2 className="text-xl font-semibold text-blue-300">Build a resume with AI</h2>
          <p className="mt-2 text-sm text-slate-400">
            Start from your verified career profile, add any missing details, and generate a first draft for your target role.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="target-role" className="mb-2 block text-sm font-medium">
                What role are you targeting?
              </label>
              <input
                id="target-role"
                value={targetRole}
                onChange={(event) => setTargetRole(event.target.value)}
                placeholder="e.g. AI Engineer"
                maxLength={120}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <div className="mb-3">
                <h3 className="font-semibold text-blue-300">Build it with a conversation</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Tell JobPilot AI about your background. It will ask one relevant follow-up question at a time.
                </p>
              </div>

              <div className="mb-4 max-h-80 space-y-3 overflow-y-auto">
                {builderMessages.length === 0 ? (
                  <div className="rounded-lg bg-slate-800/70 p-3 text-sm text-slate-300">
                    Start by telling me about your education, a project, internship, or the experience most relevant to {targetRole.trim() || "your target role"}.
                  </div>
                ) : (
                  builderMessages.map((item, index) => (
                    <div
                      key={index}
                      className={`max-w-[90%] rounded-xl p-3 text-sm ${
                        item.role === "user"
                          ? "ml-auto bg-blue-600 text-white"
                          : "mr-auto bg-slate-800 text-slate-100"
                      }`}
                    >
                      <p className="mb-1 text-[10px] font-semibold uppercase opacity-70">
                        {item.role === "user" ? "You" : "JobPilot AI"}
                      </p>
                      <p className="whitespace-pre-wrap">{item.content}</p>
                    </div>
                  ))
                )}
                {builderSending && (
                  <p className="text-xs text-slate-400">JobPilot AI is thinking...</p>
                )}
              </div>

              <form onSubmit={handleBuilderChatSend} className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={builderInput}
                  onChange={(event) => setBuilderInput(event.target.value)}
                  placeholder="Tell me about your education, skills, projects..."
                  maxLength={4000}
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={builderSending || !builderInput.trim() || targetRole.trim().length < 2}
                  className="rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {builderSending ? "Sending..." : "Send"}
                </button>
              </form>

              {builderReady && (
                <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  JobPilot AI has enough information for a first draft. You can generate it now or continue adding details.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="additional-details" className="mb-2 block text-sm font-medium">
                Additional details (optional)
              </label>
              <textarea
                id="additional-details"
                rows={5}
                value={additionalDetails}
                onChange={(event) => setAdditionalDetails(event.target.value)}
                maxLength={12000}
                placeholder="Add projects, responsibilities, achievements, links, or any information not yet in your career profile. Don't worry about formatting."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="resume-template" className="mb-2 block text-sm font-medium">
                Resume template
              </label>
              <select
                id="resume-template"
                value={selectedTemplate}
                onChange={(event) => setSelectedTemplate(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="ats_classic">ATS Classic</option>
                <option value="modern_professional">Modern Professional</option>
                <option value="executive">Executive</option>
              </select>
            </div>

            <p className="text-xs text-slate-400">
              JobPilot AI uses information from your career profile and the details you provide. It will not invent qualifications or achievements.
            </p>

            <button
              type="button"
              onClick={() => void handleBuildResume()}
              disabled={generatingResume}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generatingResume ? "Building your resume..." : "Generate resume draft"}
            </button>
          </div>
        </section>

        {generatedDraft && (
          <section className="mb-8 rounded-2xl border border-emerald-500/30 bg-slate-900/70 p-5 md:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-emerald-300">Your resume draft</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Saved as a new resume and version 1. Review the content before using it.
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/40 px-3 py-1 text-xs text-emerald-300">
                Draft saved
              </span>
            </div>

            <article className={`mx-auto max-w-3xl space-y-5 border-t-4 bg-white p-6 text-slate-900 shadow-xl md:p-10 ${
              generatedDraft.content.template === "modern_professional"
                ? "border-teal-700"
                : generatedDraft.content.template === "executive"
                  ? "border-blue-950"
                  : "border-slate-800"
            }`}>
              <header className={`border-b-2 pb-4 ${generatedDraft.content.template === "ats_classic" ? "text-center" : "text-left"} ${generatedDraft.content.template === "modern_professional" ? "border-teal-700" : generatedDraft.content.template === "executive" ? "border-blue-950" : "border-slate-800"}`}>
                <h3 className={`text-2xl font-bold ${generatedDraft.content.template === "modern_professional" ? "text-teal-800" : generatedDraft.content.template === "executive" ? "text-blue-950" : "text-slate-900"}`}>{generatedDraft.content.full_name || "Your Name"}</h3>
                <p className="mt-1 font-semibold">{generatedDraft.content.target_role}</p>
                <p className="mt-2 text-xs text-slate-600">
                  {[
                    generatedDraft.content.email,
                    generatedDraft.content.phone,
                    generatedDraft.content.location,
                  ].filter(Boolean).join(" · ")}
                </p>
              </header>

              {generatedDraft.content.professional_summary && (
                <section>
                  <h4 className={`mb-2 border-b pb-1 text-sm font-bold uppercase ${generatedDraft.content.template === "modern_professional" ? "border-teal-200 text-teal-800" : generatedDraft.content.template === "executive" ? "border-blue-200 text-blue-950" : "border-slate-300 text-slate-900"}`}>Professional Summary</h4>
                  <p className="whitespace-pre-wrap text-sm">{generatedDraft.content.professional_summary}</p>
                </section>
              )}

              {(
                [
                  ["Skills", generatedDraft.content.skills],
                  ["Experience", generatedDraft.content.experience],
                  ["Projects", generatedDraft.content.projects],
                  ["Education", generatedDraft.content.education],
                  ["Certifications", generatedDraft.content.certifications],
                  ["Achievements", generatedDraft.content.achievements],
                ] as [string, string[]][]
              ).filter(([, values]) => values.length > 0).map(([heading, values]) => (
                <section key={heading}>
                  <h4 className={`mb-2 border-b pb-1 text-sm font-bold uppercase ${generatedDraft.content.template === "modern_professional" ? "border-teal-200 text-teal-800" : generatedDraft.content.template === "executive" ? "border-blue-200 text-blue-950" : "border-slate-300 text-slate-900"}`}>{heading}</h4>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {values.map((value, index) => <li key={`${heading}-${index}`}>{value}</li>)}
                  </ul>
                </section>
              ))}
            </article>

            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => handleExportResume("pdf")} disabled={exportingFormat !== null} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50">
                {exportingFormat === "pdf" ? "Preparing PDF..." : "Download PDF"}
              </button>
              <button type="button" onClick={() => handleExportResume("docx")} disabled={exportingFormat !== null} className="rounded-xl border border-blue-500 px-5 py-3 text-sm font-semibold text-blue-200 hover:bg-blue-500/10 disabled:opacity-50">
                {exportingFormat === "docx" ? "Preparing DOCX..." : "Download DOCX"}
              </button>
              <span className="self-center text-xs text-slate-400">Exports the latest saved version of this resume.</span>
            </div>

            <div className="mt-6 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <h3 className="text-lg font-semibold text-blue-300">Edit your resume</h3>
              <p className="mt-1 text-xs text-slate-400">
                Make corrections below. Saving creates a new version and keeps the earlier version intact.
              </p>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {(
                  [["Full name", "full_name"], ["Email", "email"], ["Phone", "phone"], ["Location", "location"]] as [string, keyof GeneratedResumeContent][]
                ).map(([label, field]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-400">{label}</span>
                    <input
                      value={(generatedDraft.content[field] as string | null) ?? ""}
                      onChange={(event) => updateGeneratedDraft(field, event.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </label>
                ))}
              </div>

              <label className="mt-4 block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Professional summary</span>
                <textarea
                  rows={4}
                  value={generatedDraft.content.professional_summary ?? ""}
                  onChange={(event) => updateGeneratedDraft("professional_summary", event.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </label>

              {(
                [
                  ["Skills", "skills"],
                  ["Experience", "experience"],
                  ["Projects", "projects"],
                  ["Education", "education"],
                  ["Certifications", "certifications"],
                  ["Achievements", "achievements"],
                ] as [string, keyof GeneratedResumeContent][]
              ).map(([label, field]) => (
                <label key={field} className="mt-4 block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">{label} — one item per line</span>
                  <textarea
                    rows={Math.max(2, Math.min(6, (generatedDraft.content[field] as string[]).length))}
                    value={(generatedDraft.content[field] as string[]).join("\\n")}
                    onChange={(event) => updateGeneratedDraft(field, event.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </label>
              ))}

              <button
                type="button"
                onClick={handleSaveEditedVersion}
                disabled={savingEditedVersion}
                className="mt-5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingEditedVersion ? "Saving version..." : "Save as new version"}
              </button>
            </div>

            <div className="mt-6 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-blue-300">Version history</h3>
                  <p className="mt-1 text-xs text-slate-400">Older versions stay safe. Restore creates a new version instead of overwriting history.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadResumeVersions(generatedDraft.resume_id)}
                  disabled={loadingVersions}
                  className="rounded-lg border border-slate-600 px-3 py-2 text-xs hover:bg-slate-800 disabled:opacity-50"
                >
                  {loadingVersions ? "Refreshing..." : "Refresh history"}
                </button>
              </div>
              {loadingVersions && resumeVersions.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">Loading saved versions...</p>
              ) : resumeVersions.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">No saved versions found yet.</p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {resumeVersions.map((version) => (
                    <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-100">Version {version.version_number}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {version.change_summary || "Saved resume"} · {new Date(version.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewVersion(previewVersion === version.version_number ? null : version.version_number)}
                          className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                        >
                          {previewVersion === version.version_number ? "Hide preview" : "View version"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRestoreVersion(version.version_number)}
                          disabled={restoringVersion !== null || loadingVersions}
                          className="rounded-lg border border-blue-500/60 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/10 disabled:opacity-50"
                        >
                          {restoringVersion === version.version_number ? "Restoring..." : "Restore this version"}
                        </button>
                      </div>
                      {previewVersion === version.version_number && (
                        <div className="mt-3 w-full rounded-lg bg-slate-900 p-3 text-xs text-slate-300">
                          {version.content.professional_summary && (
                            <p className="mb-3 whitespace-pre-wrap">{version.content.professional_summary}</p>
                          )}
                          <p><span className="font-semibold text-slate-100">Skills:</span> {version.content.skills.join(", ") || "None listed"}</p>
                          <p className="mt-2"><span className="font-semibold text-slate-100">Experience:</span> {version.content.experience.join(" | ") || "None listed"}</p>
                          <p className="mt-2"><span className="font-semibold text-slate-100">Projects:</span> {version.content.projects.join(" | ") || "None listed"}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {generatedDraft.content.missing_information.length > 0 && (
              <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
                <h4 className="font-semibold text-amber-300">Information to complete</h4>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100">
                  {generatedDraft.content.missing_information.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <section className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:p-7">
          <h2 className="text-xl font-semibold">Upload an existing resume</h2>
          <p className="mt-2 text-sm text-slate-400">
            PDF and DOCX files only. Maximum file size: 10 MB.
          </p>

          <form onSubmit={handleUpload} className="mt-6 space-y-4">
            <div>
              <label htmlFor="resume-title" className="mb-2 block text-sm font-medium">
                Resume name (optional)
              </label>
              <input
                id="resume-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. AI Engineer Resume"
                maxLength={120}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="resume-file" className="mb-2 block text-sm font-medium">
                Choose your resume
              </label>
              <input
                id="resume-file"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                className="block w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-blue-700"
              />
              {selectedFile && (
                <p className="mt-2 text-xs text-slate-400">
                  {selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              )}
            </div>

            {errorMessage && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? "Uploading and extracting text..." : "Upload resume"}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:p-7">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">My resumes</h2>
              <p className="mt-1 text-sm text-slate-400">
                Your uploaded resumes are private to your account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                loadResumes()
                  .catch((error) =>
                    setErrorMessage(error instanceof Error ? error.message : "Refresh failed.")
                  )
                  .finally(() => setLoading(false));
              }}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs hover:bg-slate-800"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-slate-400">Loading your resumes...</p>
          ) : resumes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center">
              <p className="font-medium">No resumes uploaded yet</p>
              <p className="mt-2 text-sm text-slate-400">
                Upload a PDF or DOCX to start building your resume library.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {resumes.map((resume) => (
                <article
                  key={resume.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">{resume.title}</h3>
                    <p className="mt-1 truncate text-xs text-slate-400">
                      {resume.original_filename || "Generated resume"} ·{" "}
                      {new Date(resume.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
                      {resume.source_type}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAnalyze(resume.id)}
                      disabled={analyzingResumeId !== null}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {analyzingResumeId === resume.id
                        ? "Analyzing..."
                        : resume.source_type === "generated"
                          ? "Review generated draft"
                          : "Analyze with AI"}
                    </button>
                  </div>
                  {analysisByResume[resume.id] && (
                    <div className="mt-4 w-full space-y-5 border-t border-slate-800 pt-4">
                      <div>
                        <h4 className="font-semibold text-blue-300">Review and edit extracted information</h4>
                        <p className="mt-1 text-xs text-slate-400">
                          One item per line for list fields. Correct anything Gemini misunderstood before approving.
                        </p>
                      </div>

                      {(
                        [
                          ["Full name", "full_name"],
                          ["Email", "email"],
                          ["Phone", "phone"],
                          ["Location", "location"],
                          ["Professional summary", "professional_summary"],
                        ] as [string, keyof ResumeAnalysis][]
                      ).map(([label, field]) => (
                        <label key={field} className="block">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
                          <textarea
                            rows={field === "professional_summary" ? 3 : 1}
                            value={(analysisByResume[resume.id][field] as string | null) ?? ""}
                            onChange={(event) => updateAnalysisField(resume.id, field, event.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                          />
                        </label>
                      ))}

                      {(
                        [
                          ["Skills", "skills"],
                          ["Education", "education"],
                          ["Experience", "experience"],
                          ["Projects", "projects"],
                          ["Certifications", "certifications"],
                          ["Achievements", "achievements"],
                          ["Links", "links"],
                        ] as [string, keyof ResumeAnalysis][]
                      ).map(([label, field]) => (
                        <label key={field} className="block">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
                          <textarea
                            rows={Math.min(6, Math.max(2, (analysisByResume[resume.id][field] as string[]).length))}
                            value={(analysisByResume[resume.id][field] as string[]).join("\\n")}
                            onChange={(event) => updateAnalysisField(resume.id, field, event.target.value)}
                            placeholder="One item per line"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                          />
                        </label>
                      ))}

                      {analysisByResume[resume.id].missing_or_unclear.length > 0 && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-300">Needs your review</p>
                          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-100">
                            {analysisByResume[resume.id].missing_or_unclear.map((item, index) => (
                              <li key={index}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleApprove(resume.id)}
                          disabled={approvingResumeId !== null}
                          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {approvingResumeId === resume.id ? "Saving..." : "Approve and update career profile"}
                        </button>
                        {approvedResumeIds.includes(resume.id) && (
                          <span className="text-sm text-emerald-300">Approved and saved</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        Only the information you approve is merged into your shared career profile. Existing information is preserved.
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
