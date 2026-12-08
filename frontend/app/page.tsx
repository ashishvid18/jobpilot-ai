
"use client";

import { useState, useEffect, type ChangeEvent } from "react";
import { supabase } from "../lib/supabase";
import { API_BASE } from "../lib/api";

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
  match_score?: number | null;
  matched_skills?: string[];
  match_reasons?: string[];
};

type Message = {
  role: "user" | "assistant";
  content: string;
  jobs?: JobListing[];
  totalResults?: number;
  searchProvider?: string;
  savedJobKeys?: string[];
};

type ConversationSummary = {
  id: string;
  title: string;
  updated_at: string;
};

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

type ResumeScalarField =
  | "full_name"
  | "email"
  | "phone"
  | "location"
  | "professional_summary";

type ResumeListField =
  | "skills"
  | "education"
  | "experience"
  | "projects"
  | "certifications"
  | "achievements"
  | "links"
  | "missing_or_unclear";

type ChatResumeReview = {
  resumeId: string;
  fileName: string;
  analysis: ResumeAnalysis | null;
  approved: boolean;
};

type CareerProfile = {
  education: string[];
  skills: string[];
  interests: string[];
  experience: string[];
  certifications: string[];
  projects: string[];
  achievements: string[];
  professional_summary: string | null;
  preferred_roles: string[];
  preferred_industries: string[];
  preferred_locations: string[];
  work_mode: string | null;
  career_goals: string[];
};

type ListProfileField = Exclude<
  keyof CareerProfile,
  "work_mode" | "professional_summary"
>;

const profileFields: { key: ListProfileField; label: string }[] = [
  { key: "education", label: "Education" },
  { key: "skills", label: "Skills" },
  { key: "interests", label: "Interests" },
  { key: "experience", label: "Experience" },
  { key: "certifications", label: "Certifications" },
  { key: "projects", label: "Projects" },
  { key: "achievements", label: "Achievements" },
  { key: "preferred_roles", label: "Preferred roles" },
  { key: "preferred_industries", label: "Preferred industries" },
  { key: "preferred_locations", label: "Preferred locations" },
  { key: "career_goals", label: "Career goals" },
];

const resumeScalarFields: { key: ResumeScalarField; label: string }[] = [
  { key: "full_name", label: "Full name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "location", label: "Location" },
  { key: "professional_summary", label: "Professional summary" },
];

const resumeListFields: { key: ResumeListField; label: string }[] = [
  { key: "skills", label: "Skills" },
  { key: "education", label: "Education" },
  { key: "experience", label: "Experience" },
  { key: "projects", label: "Projects" },
  { key: "certifications", label: "Certifications" },
  { key: "achievements", label: "Achievements" },
  { key: "links", label: "Links" },
  { key: "missing_or_unclear", label: "Missing or unclear" },
];

type ChatResponse = {
  reply: string;
  conversation_id: string;
  profile: CareerProfile;
  profile_updated: boolean;
};

function isCareerProfile(value: unknown): value is CareerProfile {
  if (typeof value !== "object" || value === null) return false;

  const profile = value as Record<string, unknown>;

  const listFields = [
    "education",
    "skills",
    "interests",
    "experience",
    "certifications",
    "projects",
    "achievements",
    "preferred_roles",
    "preferred_industries",
    "preferred_locations",
    "career_goals",
  ];

  return (
    listFields.every(
      (field) =>
        Array.isArray(profile[field]) &&
        profile[field].every((item) => typeof item === "string")
    ) &&
    (typeof profile.professional_summary === "string" ||
      profile.professional_summary === null) &&
    (typeof profile.work_mode === "string" ||
      profile.work_mode === null)
  );
}

function isResumeAnalysis(value: unknown): value is ResumeAnalysis {
  if (typeof value !== "object" || value === null) return false;
  const analysis = value as Record<string, unknown>;

  const scalarFields: ResumeScalarField[] = [
    "full_name",
    "email",
    "phone",
    "location",
    "professional_summary",
  ];
  const listFields: ResumeListField[] = [
    "skills",
    "education",
    "experience",
    "projects",
    "certifications",
    "achievements",
    "links",
    "missing_or_unclear",
  ];

  return (
    scalarFields.every(
      (field) =>
        typeof analysis[field] === "string" || analysis[field] === null
    ) &&
    listFields.every(
      (field) =>
        Array.isArray(analysis[field]) &&
        analysis[field].every((item) => typeof item === "string")
    )
  );
}

function isResumeUploadResponse(
  value: unknown
): value is { resume: { id: string } } {
  if (typeof value !== "object" || value === null || !("resume" in value)) {
    return false;
  }

  const resume = value.resume;
  return (
    typeof resume === "object" &&
    resume !== null &&
    "id" in resume &&
    typeof resume.id === "string"
  );
}

function isChatResponse(value: unknown): value is ChatResponse {
  if (typeof value !== "object" || value === null) return false;

  const data = value as Record<string, unknown>;

  return (
    typeof data.reply === "string" &&
    typeof data.conversation_id === "string" &&
    isCareerProfile(data.profile) &&
    typeof data.profile_updated === "boolean"
  );
}

const emptyProfile: CareerProfile = {
  education: [],
  skills: [],
  interests: [],
  experience: [],
  certifications: [],
  projects: [],
  achievements: [],
  professional_summary: null,
  preferred_roles: [],
  preferred_industries: [],
  preferred_locations: [],
  work_mode: null,
  career_goals: [],
};

// Read the current Supabase access token before calling protected backend routes.
async function getAccessToken(): Promise<string> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error("Missing authentication token. Please log in again.");
  }

  return session.access_token;
}

function getApiErrorMessage(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "detail" in value &&
    typeof value.detail === "string"
  ) {
    return value.detail;
  }

  return fallback;
}

function getRequestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return `Could not connect to the backend at ${API_BASE}. Check that it is running and try again.`;
  }

  return error instanceof Error ? error.message : fallback;
}

function isJobSearchRequest(message: string): boolean {
  const text = message.toLowerCase().trim();

  const searchPatterns = [
    /\b(find|search|show|look for|discover|list|browse|get me)\b.{0,60}\b(jobs?|openings?|vacancies|job opportunities)\b/i,
    /\b(jobs?|openings?|vacancies)\b.{0,50}\b(at|in|near|from)\b/i,
    /\b(job listings|job opportunities|current openings|latest openings)\b/i,
    /\b(who is hiring|companies hiring)\b/i,
  ];

  return searchPatterns.some((pattern) => pattern.test(text));
}

type ParsedJobSearch = {
  query: string;
  searchType: "jobs" | "company";
  location: string | null;
  postedWithin: "24h" | "7d" | "30d" | "any";
  country: string;
};

function parseJobSearchRequest(message: string): ParsedJobSearch {
  const text = message.trim();

  const companySearchMatch = text.match(
    /\b(jobs?|openings?|vacancies)\s+(at|in)\s+(.+?)(?=\s+(?:in|near|around|posted|published|within|last|past|today|from|for|with)\b|[,.!?]|$)/i
  );
  const precedingQuery = companySearchMatch
    ? text
        .slice(0, companySearchMatch.index)
        .replace(/^(please\s+)?(find|search|show|look for|discover|list|browse|get me)\s+/i, "")
        .replace(/^for\s+/i, "")
        .trim()
    : "";
  const commonLocations = new Set([
    "ahmedabad",
    "bangalore",
    "bengaluru",
    "chennai",
    "delhi",
    "gurgaon",
    "gurugram",
    "hyderabad",
    "india",
    "jaipur",
    "kochi",
    "kolkata",
    "mumbai",
    "new delhi",
    "noida",
    "pune",
  ]);
  const companyName = companySearchMatch?.[3]?.trim() ?? "";
  const companySearchRequested =
    Boolean(companySearchMatch) &&
    (companySearchMatch?.[2].toLowerCase() === "at" ||
      (!precedingQuery && !commonLocations.has(companyName.toLowerCase())));
  const explicitCompanySearch =
    /\b(company|companies)\s+(search|jobs|openings)\b/i.test(text);
  const searchType =
    companySearchRequested || explicitCompanySearch ? "company" : "jobs";

  const postedWithin = /\b(last 24 hours|past 24 hours|today)\b/i.test(text)
    ? "24h"
    : /\b(last 7 days|past week|this week)\b/i.test(text)
      ? "7d"
      : /\b(last 30 days|past month|this month)\b/i.test(text)
        ? "30d"
        : "any";

  const locationSearchText =
    companySearchRequested && companySearchMatch
      ? text.slice(
          companySearchMatch.index! + companySearchMatch[0].length
        )
      : text;
  const locationMatch = locationSearchText.match(
    /\b(?:in|near|around)\s+([A-Z][A-Za-z .-]+?)(?=\s+(?:posted|from|for|with)\b|[,.!?]|$)/i
  );

  let query = companySearchRequested
    ? companyName
    : text
        .replace(/^(please\s+)?(find|search|show|look for|discover|list|browse|get me)\s+/i, "")
        .replace(/\b(jobs?|openings?|vacancies|job opportunities)\b/gi, "")
        .replace(/\b(posted|published)\s+(in\s+)?(the\s+)?(last\s+)?(24 hours|7 days|week|30 days|month|today)\b/gi, "")
        .replace(/\b(last 24 hours|past 24 hours|today|last 7 days|past week|this week|last 30 days|past month|this month)\b/gi, "")
        .trim();

  if (locationMatch && !companySearchRequested) {
    query = query.replace(locationMatch[0], "").trim();
  }

  query = query.replace(/\b(in|near|around)\s*$/i, "").trim();

  if (searchType === "company") {
    query = query.replace(
      /^(company|companies)\s+(search|jobs|openings)\s+(for\s+)?/i,
      ""
    );
    query = query.replace(/^(at|for|from)\s+/i, "").trim();
  }

  return {
    query: query.length >= 2 ? query : locationMatch ? "jobs" : text,
    searchType,
    location: locationMatch?.[1]?.trim() ?? null,
    postedWithin,
    country: "in",
  };
}

async function analyzeUploadedResume(
  resumeId: string,
  accessToken: string
): Promise<ResumeAnalysis> {
  const response = await fetch(`${API_BASE}/resumes/${resumeId}/analyze`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getApiErrorMessage(data, "Resume analysis failed."));
  }
  if (!isResumeAnalysis(data)) {
    throw new Error("The backend returned invalid resume analysis data.");
  }

  return data;
}


async function fetchConversations(): Promise<ConversationSummary[]> {
  const accessToken = await getAccessToken();
  const response = await fetch(`${API_BASE}/conversations`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("Could not load your conversations.");
  return response.json();
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello! I'm JobPilot AI. Tell me about your career goals, skills, or the job you're looking for.",
    },
  ]);

  // Authentication state
  const [authLoading, setAuthLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let initialCheckComplete = false;

    // Listen for login/logout events after the initial session check.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;

      if (session?.user) {
        setUserEmail(session.user.email ?? null);
        setAuthLoading(false);
      } else if (initialCheckComplete) {
        setUserEmail(null);
        setAuthLoading(false);
        window.location.replace("/auth");
      }
    });

    // Check whether a valid session already exists.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!isMounted) return;

      initialCheckComplete = true;

      if (error || !data.session) {
        setUserEmail(null);
        setAuthLoading(false);
        window.location.replace("/auth");
        return;
      }

      setUserEmail(data.session.user.email ?? null);
      setAuthLoading(false);
      fetchConversations()
        .then(setConversations)
        .catch((error) => console.error("Conversation history error:", error));
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [profile, setProfile] = useState<CareerProfile>(emptyProfile);
  const [profileError, setProfileError] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeAction, setResumeAction] = useState<
    "uploading" | "analyzing" | "approving" | null
  >(null);
  const [resumeReview, setResumeReview] = useState<ChatResumeReview | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [resumeStatus, setResumeStatus] = useState("");

  // Saved-job state is shared with the standalone Job Hunting page.
  const [savedJobKeys, setSavedJobKeys] = useState<Set<string>>(new Set());
  const [savingJobKey, setSavingJobKey] = useState<string | null>(null);
  const [bookmarkMessage, setBookmarkMessage] = useState("");
  const [trackedJobKeys, setTrackedJobKeys] = useState<Set<string>>(new Set());
  const [trackingJobKey, setTrackingJobKey] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [draftProfile, setDraftProfile] =
    useState<CareerProfile>(emptyProfile);

  const [editedFields, setEditedFields] = useState<Set<keyof CareerProfile>>(
    new Set()
  );

  const startEditing = () => {
    setDraftProfile({
      ...profile,
      education: [...profile.education],
      skills: [...profile.skills],
      interests: [...profile.interests],
      experience: [...profile.experience],
      certifications: [...profile.certifications],
      projects: [...profile.projects],
      achievements: [...profile.achievements],
      preferred_roles: [...profile.preferred_roles],
      preferred_industries: [...profile.preferred_industries],
      preferred_locations: [...profile.preferred_locations],
      career_goals: [...profile.career_goals],
    });

    setEditedFields(new Set());
    setProfileError("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraftProfile(profile);
    setEditedFields(new Set());
    setProfileError("");
    setIsEditing(false);
  };

  const updateListField = (field: ListProfileField, value: string) => {
    setDraftProfile((previous) => ({
      ...previous,
      [field]: value.split("\n"),
    }));

    setEditedFields((previous) => {
      const next = new Set(previous);
      next.add(field);
      return next;
    });
  };

  const updateWorkMode = (value: string) => {
    setDraftProfile((previous) => ({
      ...previous,
      work_mode: value,
    }));

    setEditedFields((previous) => {
      const next = new Set(previous);
      next.add("work_mode");
      return next;
    });
  };

  const updateProfessionalSummary = (value: string) => {
    setDraftProfile((previous) => ({
      ...previous,
      professional_summary: value,
    }));

    setEditedFields((previous) => {
      const next = new Set(previous);
      next.add("professional_summary");
      return next;
    });
  };

  const startNewConversation = () => {
    setConversationId(null);
    setMessages([
      {
        role: "assistant",
        content: "Hello! I'm JobPilot AI. Tell me about your career goals, skills, or the job you're looking for.",
      },
    ]);
    setProfileError("");
    setIsEditing(false);
  };

  const openConversation = async (id: string) => {
    if (isLoading || historyLoading) return;
    setHistoryLoading(true);
    setProfileError("");
    try {
      const accessToken = await getAccessToken();
      const [messagesResponse, profileResponse] = await Promise.all([
        fetch(`${API_BASE}/conversations/${id}/messages`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch(`${API_BASE}/profile/${id}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (!messagesResponse.ok) throw new Error("Could not open this conversation.");
      if (!profileResponse.ok) throw new Error("Could not load your career profile.");
      const savedMessages = await messagesResponse.json();
      const savedProfile: unknown = await profileResponse.json();
      if (!Array.isArray(savedMessages) || !isCareerProfile(savedProfile)) {
        throw new Error("The backend returned invalid conversation data.");
      }
      setMessages(savedMessages.map((item: { role: "user" | "assistant"; content: string }) => ({
        role: item.role,
        content: item.content,
      })));
      setConversationId(id);
      setProfile(savedProfile);
      setDraftProfile(savedProfile);
      setIsEditing(false);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Could not open conversation.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleResumeFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setResumeFile(event.target.files?.[0] ?? null);
    setResumeError("");
    setResumeStatus("");
  };

  const handleResumeUpload = async () => {
    if (!resumeFile || resumeAction) return;

    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(resumeFile.type)) {
      setResumeError("Only PDF and DOCX files are supported.");
      return;
    }
    if (resumeFile.size > 10 * 1024 * 1024) {
      setResumeError("The maximum file size is 10 MB.");
      return;
    }

    setResumeAction("uploading");
    setResumeError("");
    setResumeStatus("Uploading your resume...");

    try {
      const accessToken = await getAccessToken();
      const formData = new FormData();
      formData.append("file", resumeFile);
      formData.append("title", resumeFile.name);

      const uploadResponse = await fetch(`${API_BASE}/resumes/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      const uploadData: unknown = await uploadResponse.json().catch(() => null);

      if (!uploadResponse.ok) {
        throw new Error(
          getApiErrorMessage(uploadData, "Resume upload failed.")
        );
      }
      if (!isResumeUploadResponse(uploadData)) {
        throw new Error("The backend returned an invalid resume upload response.");
      }

      const resumeId = uploadData.resume.id;
      setResumeReview({
        resumeId,
        fileName: resumeFile.name,
        analysis: null,
        approved: false,
      });
      setResumeFile(null);
      const fileInput = document.getElementById("chat-resume-file");
      if (fileInput instanceof HTMLInputElement) fileInput.value = "";

      setResumeAction("analyzing");
      setResumeStatus("Resume uploaded. AI analysis is in progress...");
      const analysis = await analyzeUploadedResume(resumeId, accessToken);
      setResumeReview((current) =>
        current?.resumeId === resumeId ? { ...current, analysis } : current
      );
      setResumeStatus("Analysis complete. Review the extracted details below.");
    } catch (error) {
      setResumeError(
        getRequestErrorMessage(error, "Something went wrong with the resume.")
      );
      setResumeStatus("");
    } finally {
      setResumeAction(null);
    }
  };

  const retryResumeAnalysis = async () => {
    if (!resumeReview || resumeReview.analysis || resumeAction) return;

    setResumeAction("analyzing");
    setResumeError("");
    setResumeStatus("AI analysis is in progress...");
    try {
      const accessToken = await getAccessToken();
      const analysis = await analyzeUploadedResume(
        resumeReview.resumeId,
        accessToken
      );
      setResumeReview((current) =>
        current?.resumeId === resumeReview.resumeId
          ? { ...current, analysis }
          : current
      );
      setResumeStatus("Analysis complete. Review the extracted details below.");
    } catch (error) {
      setResumeError(
        getRequestErrorMessage(error, "Resume analysis failed.")
      );
      setResumeStatus("");
    } finally {
      setResumeAction(null);
    }
  };

  const updateResumeScalar = (field: ResumeScalarField, value: string) => {
    setResumeReview((current) => {
      if (!current?.analysis) return current;
      return {
        ...current,
        analysis: { ...current.analysis, [field]: value || null },
      };
    });
  };

  const updateResumeList = (field: ResumeListField, value: string) => {
    setResumeReview((current) => {
      if (!current?.analysis) return current;
      return {
        ...current,
        analysis: {
          ...current.analysis,
          [field]: value
            .split(/\r?\n/)
            .map((item) => item.trim())
            .filter(Boolean),
        },
      };
    });
  };

  const approveResumeProfile = async () => {
    if (!resumeReview?.analysis || resumeReview.approved || resumeAction) return;
    if (isEditing) {
      setResumeError("Save or cancel profile edits before approving resume details.");
      return;
    }

    setResumeAction("approving");
    setResumeError("");
    setResumeStatus("Updating your career profile...");

    try {
      const accessToken = await getAccessToken();
      const response = await fetch(
        `${API_BASE}/resumes/${resumeReview.resumeId}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(resumeReview.analysis),
        }
      );
      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(getApiErrorMessage(data, "Could not approve resume details."));
      }
      if (
        typeof data !== "object" ||
        data === null ||
        !("profile" in data) ||
        !isCareerProfile(data.profile)
      ) {
        throw new Error("The backend returned an invalid career profile.");
      }

      setProfile(data.profile);
      setDraftProfile(data.profile);
      setResumeReview((current) =>
        current?.resumeId === resumeReview.resumeId
          ? { ...current, approved: true }
          : current
      );
      setResumeStatus("Approved resume details have been added to your career profile.");
    } catch (error) {
      setResumeError(
        getRequestErrorMessage(error, "Could not update your career profile.")
      );
      setResumeStatus("");
    } finally {
      setResumeAction(null);
    }
  };

  const saveProfile = async () => {
    if (!conversationId || isSaving) return;

    setIsSaving(true);
    setProfileError("");

    const normalizedProfile = { ...draftProfile };
    for (const { key } of profileFields) {
      normalizedProfile[key] = normalizedProfile[key]
        .map((item) => item.trim())
        .filter(Boolean);
    }
    normalizedProfile.work_mode =
      normalizedProfile.work_mode?.trim() || null;
    normalizedProfile.professional_summary =
      normalizedProfile.professional_summary?.trim() || null;

    try {
      const accessToken = await getAccessToken();
      const response = await fetch(
        `${API_BASE}/profile/${conversationId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            profile: normalizedProfile,
            manually_edited_fields: Array.from(editedFields),
          }),
        }
      );

      const data: unknown = await response.json();

      if (!response.ok) {
        const detail =
          typeof data === "object" &&
          data !== null &&
          "detail" in data &&
          typeof data.detail === "string"
            ? data.detail
            : "Could not save your profile.";

        throw new Error(detail);
      }

      if (!isCareerProfile(data)) {
        throw new Error("The backend returned an invalid profile.");
      }

      setProfile(data);
      setDraftProfile(data);
      setEditedFields(new Set());
      setIsEditing(false);
    } catch (error) {
      console.error("Profile save error:", error);

      setProfileError(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const getJobKey = (job: JobListing): string =>
    `${job.provider}:${job.external_id}`;

  const loadSavedJobKeys = async (): Promise<Set<string>> => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("Could not verify your account for saved jobs. Please log in again.");
    }

    const { data, error } = await supabase
      .from("saved_jobs")
      .select("provider, external_id")
      .eq("user_id", user.id);

    if (error) throw error;

    return new Set(
      (data || []).map((item) => `${item.provider}:${item.external_id}`)
    );
  };

  const loadTrackedJobKeys = async (): Promise<Set<string>> => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("Could not verify your account for application tracking. Please log in again.");
    }

    const { data, error } = await supabase
      .from("job_applications")
      .select("provider, external_id")
      .eq("user_id", user.id);

    if (error) throw error;

    return new Set(
      (data || []).map((item) => `${item.provider}:${item.external_id}`)
    );
  };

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
        const { error } = await supabase
          .from("saved_jobs")
          .delete()
          .eq("user_id", user.id)
          .eq("provider", job.provider)
          .eq("external_id", job.external_id);

        if (error) throw error;

        setSavedJobKeys((previous) => {
          const updated = new Set(previous);
          updated.delete(key);
          return updated;
        });
        setBookmarkMessage("Job removed from your saved jobs.");
      } else {
        const { error } = await supabase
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

        if (error) {
          if (error.code === "23505") {
            setSavedJobKeys((previous) => new Set(previous).add(key));
            setBookmarkMessage("This job is already saved.");
            return;
          }
          throw error;
        }

        setSavedJobKeys((previous) => new Set(previous).add(key));
        setBookmarkMessage("Job saved successfully!");
      }
    } catch (error) {
      console.error("Bookmark operation failed:", error);
      setBookmarkMessage(
        error instanceof Error ? error.message : "Could not update saved job."
      );
    } finally {
      setSavingJobKey(null);
    }
  };

  const handleTrackJob = async (job: JobListing) => {
    const key = getJobKey(job);
    if (trackedJobKeys.has(key) || trackingJobKey) return;

    setTrackingJobKey(key);
    setBookmarkMessage("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please log in again to track this job.");
      }

      const { error } = await supabase.from("job_applications").insert({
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

      if (error) {
        if (error.code === "23505") {
          setTrackedJobKeys((previous) => new Set(previous).add(key));
          setBookmarkMessage("This job is already in your application tracker.");
          return;
        }
        throw error;
      }

      setTrackedJobKeys((previous) => new Set(previous).add(key));
      setBookmarkMessage("Job added to your application tracker with status Saved.");
    } catch (error) {
      console.error("Application tracking error:", error);
      setBookmarkMessage(
        error instanceof Error ? error.message : "Could not track this job."
      );
    } finally {
      setTrackingJobKey(null);
    }
  };

  const sendMessage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const userMessage = input.trim();

    if (!userMessage || isLoading || isEditing) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", content: userMessage },
    ]);

    setInput("");
    setIsLoading(true);

    try {
      const accessToken = await getAccessToken();
      // Handle job-search requests separately from normal AI chat.
      if (isJobSearchRequest(userMessage)) {
        const search = parseJobSearchRequest(userMessage);

        const jobResponse = await fetch(`${API_BASE}/jobs/search`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            query: search.query,
            search_type: search.searchType,
            country: search.country,
            location: search.location,
            posted_within: search.postedWithin,
            page: 1,
            results_per_page: 10,
          }),
        });

        const jobData: unknown = await jobResponse.json().catch(() => null);

        if (!jobResponse.ok) {
          throw new Error(
            getApiErrorMessage(jobData, "Job search failed. Please try again.")
          );
        }

        if (
          typeof jobData !== "object" ||
          jobData === null ||
          !("jobs" in jobData) ||
          !Array.isArray(jobData.jobs)
        ) {
          throw new Error("The job search API returned an invalid response.");
        }

        const result = jobData as {
          jobs: JobListing[];
          total_results: number;
          provider: string;
        };

        try {
          const [existingSavedKeys, existingTrackedKeys] = await Promise.all([
            loadSavedJobKeys(),
            loadTrackedJobKeys(),
          ]);
          setSavedJobKeys(existingSavedKeys);
          setTrackedJobKeys(existingTrackedKeys);
          setBookmarkMessage("");
        } catch (bookmarkLoadError) {
          console.error("Could not load saved-job status:", bookmarkLoadError);
          setBookmarkMessage(
            "Jobs loaded, but saved-job status could not be retrieved. You can still try saving a job."
          );
        }

        setMessages((previous) => [
          ...previous,
          {
            role: "assistant",
            content:
              result.jobs.length > 0
                ? `I found ${result.total_results} matching opportunities. Here are the first ${result.jobs.length} results:`
                : "I couldn't find matching jobs with those search criteria. Try another role, company, or location.",
            jobs: result.jobs,
            totalResults: result.total_results,
            searchProvider: result.provider,
          },
        ]);

        return;
      }

      const response = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          message: userMessage,
          conversation_id: conversationId,
        }),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        const detail =
          typeof data === "object" &&
          data !== null &&
          "detail" in data &&
          typeof data.detail === "string"
            ? data.detail
            : "The chat request failed.";

        throw new Error(detail);
      }

      if (!isChatResponse(data)) {
        throw new Error("The backend returned an invalid chat response.");
      }

      setConversationId(data.conversation_id);
      setProfile(data.profile);
      setProfileError("");
      fetchConversations()
        .then(setConversations)
        .catch((error) => console.error("Conversation refresh error:", error));

      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.reply },
      ]);
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error.message);
      setProfileError("Could not log out. Please try again.");
      return;
    }

    window.location.replace("/auth");
  };

  const profileSections = profileFields.map((field) => ({
    title: field.label,
    key: field.key,
    items: isEditing ? draftProfile[field.key] : profile[field.key],
  }));
  const reviewedAnalysis = resumeReview?.analysis ?? null;
  const hasProfileDetails =
    profileFields.some(({ key }) => profile[key].length > 0) ||
    Boolean(profile.professional_summary || profile.work_mode);

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Checking your session...
      </main>
    );
  }

  if (!userEmail) {
    return null;
  }

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-6">
      <div className="mx-auto flex min-h-[94vh] w-full max-w-7xl flex-col">
        <header className="mb-6 flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-blue-400">
              JobPilot AI
            </h1>
            <p className="mt-1 text-slate-400">
              Your personal AI career assistant
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <div className="min-w-0">
              <p className="text-xs text-slate-400">Logged in as</p>
              <p className="truncate text-sm font-medium text-white">
                {userEmail}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="shrink-0 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              Logout
            </button>
          </div>
        </header>

        <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-4">

          {/* CONVERSATION HISTORY */}
          <aside className="h-fit rounded-2xl border border-slate-800 bg-slate-900/50 p-4 lg:col-span-1">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Your conversations</h2>
              <button
                type="button"
                onClick={startNewConversation}
                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium hover:bg-blue-700"
              >
                + New chat
              </button>
            </div>
            {historyLoading && <p className="text-xs text-slate-400">Loading conversation...</p>}
            {conversations.length === 0 ? (
              <p className="text-xs leading-5 text-slate-500">Your saved conversations will appear here.</p>
            ) : (
              <div className="max-h-[60vh] space-y-2 overflow-y-auto">
                {conversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => openConversation(conversation.id)}
                    disabled={historyLoading || isLoading}
                    className={`w-full rounded-lg border px-3 py-3 text-left text-xs transition ${conversationId === conversation.id ? "border-blue-500 bg-blue-500/10 text-white" : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"}`}
                  >
                    <span className="block line-clamp-2 font-medium">{conversation.title || "New conversation"}</span>
                    <span className="mt-1 block text-[10px] text-slate-500">
                      {new Date(conversation.updated_at).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* CHAT PANEL */}
          <section className="flex min-h-[65vh] flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-4 lg:col-span-2">

            <div className="mb-4 border-b border-slate-800 pb-3">
              <h2 className="text-lg font-semibold">
                Career Assistant
              </h2>
              <p className="text-sm text-slate-400">
                Tell me about yourself and your career goals.
              </p>
            </div>

            <section
              aria-label="Conversation"
              aria-live="polite"
              className="flex-1 space-y-5 overflow-y-auto py-4"
            >
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${
                    message.role === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                      message.role === "user"
                        ? "bg-blue-600"
                        : "bg-slate-800"
                    }`}
                  >
                    <p className="mb-1 text-xs text-slate-300">
                      {message.role === "user" ? "You" : "JobPilot AI"}
                    </p>

                    <p className="whitespace-pre-wrap text-sm leading-6">
                      {message.content}
                    </p>
                    {message.jobs && message.jobs.length > 0 && (
                      <div className="mt-4 space-y-3">
                        {message.jobs.map((job) => {
                          const jobKey = getJobKey(job);
                          const isTracked = trackedJobKeys.has(jobKey);

                          return (
                            <article
                              key={jobKey}
                              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3"
                            >
                            <h3 className="font-semibold text-blue-300">
                              {job.title}
                            </h3>

                            <p className="mt-1 text-sm text-slate-300">
                              {job.company || "Company not specified"}
                            </p>

                            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
                              {job.location && (
                                <span className="rounded-md bg-slate-800 px-2 py-1">
                                  {job.location}
                                </span>
                              )}

                              {job.employment_type && (
                                <span className="rounded-md bg-slate-800 px-2 py-1">
                                  {job.employment_type}
                                </span>
                              )}

                              {job.posted_at && (
                                <span className="rounded-md bg-slate-800 px-2 py-1">
                                  Posted: {new Date(job.posted_at).toLocaleDateString()}
                                </span>
                              )}
                            </div>

                            {job.description && (
                              <p className="mt-3 text-xs leading-5 text-slate-400">
                                {job.description
                                  .replace(/<[^>]*>/g, " ")
                                  .replace(/\s+/g, " ")
                                  .trim()
                                  .slice(0, 250)}
                                {job.description.length > 250 ? "..." : ""}
                              </p>
                            )}

                            {job.match_score != null && (
                              <p className="mt-2 text-xs font-medium text-emerald-400">
                                Match score: {job.match_score}%
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                              <span className="text-xs text-slate-500">
                                Source: {job.provider}
                              </span>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleBookmark(job)}
                                  disabled={savingJobKey !== null}
                                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    savedJobKeys.has(getJobKey(job))
                                      ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                                      : "border border-slate-600 text-slate-200 hover:bg-slate-800"
                                  }`}
                                >
                                  {savingJobKey === getJobKey(job)
                                    ? "Updating..."
                                    : savedJobKeys.has(getJobKey(job))
                                      ? "Saved ✓"
                                      : "Save Job"}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleTrackJob(job)}
                                  disabled={trackingJobKey !== null || isTracked}
                                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    isTracked
                                      ? "border border-blue-500/40 bg-blue-500/10 text-blue-300"
                                      : "border border-slate-600 text-slate-200 hover:bg-slate-800"
                                  }`}
                                >
                                  {trackingJobKey === jobKey
                                    ? "Adding..."
                                    : isTracked
                                      ? "✓ In Tracker"
                                      : "Track Job"}
                                </button>

                                {(job.apply_url || job.source_url) && (
                                  <a
                                    href={job.apply_url || job.source_url || "#"}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                                  >
                                    View Job ↗
                                  </a>
                                )}
                              </div>
                            </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {resumeReview && (
                <section
                  aria-label="Resume analysis and approval"
                  className="rounded-xl border border-blue-500/30 bg-slate-950/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-blue-300">
                        Resume analysis
                      </h3>
                      <p className="mt-1 break-all text-xs text-slate-400">
                        {resumeReview.fileName}
                      </p>
                    </div>
                    {resumeReview.approved && (
                      <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-300">
                        Approved
                      </span>
                    )}
                  </div>

                  {reviewedAnalysis ? (
                    <>
                      <p className="mt-3 text-xs leading-5 text-slate-400">
                        Review the AI-extracted details before approval. Education,
                        skills, experience, projects, certifications, achievements,
                        and a missing professional summary are merged into your
                        career profile. Other extracted details remain with the
                        reviewed resume.
                      </p>
                      <details open className="mt-3 rounded-lg border border-slate-800 p-3">
                        <summary className="cursor-pointer text-sm font-medium text-slate-200">
                          Review extracted details
                        </summary>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {resumeScalarFields.map(({ key, label }) => (
                            <div
                              key={key}
                              className={key === "professional_summary" ? "sm:col-span-2" : ""}
                            >
                              <label
                                htmlFor={`chat-resume-${key}`}
                                className="mb-1 block text-xs font-medium text-slate-400"
                              >
                                {label}
                              </label>
                              {key === "professional_summary" ? (
                                <textarea
                                  id={`chat-resume-${key}`}
                                  value={reviewedAnalysis[key] ?? ""}
                                  onChange={(event) =>
                                    updateResumeScalar(key, event.target.value)
                                  }
                                  disabled={resumeReview.approved || resumeAction !== null}
                                  rows={3}
                                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                                />
                              ) : (
                                <input
                                  id={`chat-resume-${key}`}
                                  type="text"
                                  value={reviewedAnalysis[key] ?? ""}
                                  onChange={(event) =>
                                    updateResumeScalar(key, event.target.value)
                                  }
                                  disabled={resumeReview.approved || resumeAction !== null}
                                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 grid gap-3">
                          {resumeListFields.map(({ key, label }) => (
                            <div key={key}>
                              <label
                                htmlFor={`chat-resume-${key}`}
                                className="mb-1 block text-xs font-medium text-slate-400"
                              >
                                {label} (one per line)
                              </label>
                              <textarea
                                id={`chat-resume-${key}`}
                                value={reviewedAnalysis[key].join("\n")}
                                onChange={(event) =>
                                  updateResumeList(key, event.target.value)
                                }
                                disabled={resumeReview.approved || resumeAction !== null}
                                rows={Math.min(
                                  5,
                                  Math.max(2, reviewedAnalysis[key].length + 1)
                                )}
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                              />
                            </div>
                          ))}
                        </div>
                      </details>
                      {isEditing && !resumeReview.approved && (
                        <p className="mt-3 text-xs text-amber-300">
                          Save or cancel profile edits before approving these details.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={approveResumeProfile}
                        disabled={
                          resumeReview.approved ||
                          resumeAction !== null ||
                          isEditing
                        }
                        className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {resumeReview.approved
                          ? "Profile updated"
                          : resumeAction === "approving"
                            ? "Updating profile..."
                            : "Approve and update career profile"}
                      </button>
                    </>
                  ) : (
                    <div className="mt-3">
                      <p className="text-sm text-slate-400">
                        {resumeAction === "analyzing"
                          ? "AI analysis is in progress..."
                          : "The resume is uploaded, but analysis is not available yet."}
                      </p>
                      {resumeAction !== "analyzing" && (
                        <button
                          type="button"
                          onClick={retryResumeAnalysis}
                          disabled={resumeAction !== null}
                          className="mt-3 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                        >
                          Retry analysis
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              {bookmarkMessage && (
                <p className="text-xs text-emerald-300" role="status">
                  {bookmarkMessage}
                </p>
              )}

              {isLoading && (
                <p className="text-sm text-slate-400" role="status">
                  JobPilot AI is thinking...
                </p>
              )}
            </section>

            <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="chat-resume-file"
                    className="mb-2 block text-sm font-medium text-slate-200"
                  >
                    Upload a resume (PDF or DOCX, max 10 MB)
                  </label>
                  <input
                    id="chat-resume-file"
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleResumeFileChange}
                    disabled={resumeAction !== null}
                    className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-medium file:text-white hover:file:bg-slate-700 disabled:opacity-50"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleResumeUpload}
                  disabled={!resumeFile || resumeAction !== null}
                  className="shrink-0 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resumeAction === "uploading"
                    ? "Uploading..."
                    : resumeAction === "analyzing"
                      ? "Analyzing..."
                      : "Upload & analyze"}
                </button>
              </div>
              {resumeError && (
                <p role="alert" className="mt-2 text-xs text-red-400">
                  {resumeError}
                </p>
              )}
              {resumeStatus && (
                <p role="status" className="mt-2 text-xs text-emerald-300">
                  {resumeStatus}
                </p>
              )}
            </div>

            <form onSubmit={sendMessage} className="flex gap-3 border-t border-slate-800 pt-4">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                aria-label="Message"
                disabled={isEditing}
                placeholder="Ask about careers, skills, or jobs..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
              />

              <button
                type="submit"
                disabled={!input.trim() || isLoading || isEditing}
                className="shrink-0 rounded-xl bg-blue-600 px-5 font-medium hover:bg-blue-700 disabled:opacity-40"
              >
                Send <span aria-hidden="true">➤</span>
              </button>
            </form>
          </section>

          {/* CAREER PROFILE PANEL */}
          <aside className="h-fit rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Career Profile</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {isEditing
                    ? "Edit your career information"
                    : "Your career information"}
                </p>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  onClick={startEditing}
                  disabled={!conversationId || isLoading}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Edit Profile
                </button>
              )}
            </div>

            {profileError && (
              <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
                {profileError}
              </p>
            )}

            {!conversationId && !hasProfileDetails && (
              <div className="mb-4 rounded-xl border border-dashed border-slate-700 p-4 text-center">
                <p className="text-sm text-slate-300">
                  Your profile is waiting!
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Start chatting to build your career profile.
                </p>
              </div>
            )}

            {profileSections.map((section) => (
              <div
                key={section.key}
                className="border-b border-slate-800 py-4 last:border-0"
              >
                <h3 className="mb-2 text-sm font-semibold text-slate-300">
                  {section.title}
                </h3>

                {isEditing ? (
                  <textarea
                    aria-label={section.title}
                    value={section.items.join("\n")}
                    onChange={(e) =>
                      updateListField(section.key, e.target.value)
                    }
                    disabled={isSaving}
                    rows={Math.max(3, Math.min(6, section.items.length + 1))}
                    placeholder={`Enter ${section.title.toLowerCase()}, one per line`}
                    className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                  />
                ) : section.items.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {section.items.map((item, index) => (
                      <span
                        key={`${item}-${index}`}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Not provided yet</p>
                )}
              </div>
            ))}

            <div className="border-t border-slate-800 py-4">
              <label
                htmlFor="professional-summary"
                className="mb-2 block text-sm font-semibold text-slate-300"
              >
                Professional summary
              </label>
              {isEditing ? (
                <textarea
                  id="professional-summary"
                  value={draftProfile.professional_summary ?? ""}
                  onChange={(event) =>
                    updateProfessionalSummary(event.target.value)
                  }
                  disabled={isSaving}
                  rows={4}
                  placeholder="A concise summary of your professional background"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                />
              ) : (
                <p className="whitespace-pre-wrap text-sm text-slate-400">
                  {profile.professional_summary || "Not provided yet"}
                </p>
              )}
            </div>

            <div className="border-t border-slate-800 pt-4">
              <label
                htmlFor="work-mode"
                className="mb-2 block text-sm font-semibold text-slate-300"
              >
                Work mode
              </label>

              {isEditing ? (
                <input
                  id="work-mode"
                  type="text"
                  value={draftProfile.work_mode ?? ""}
                  onChange={(e) => updateWorkMode(e.target.value)}
                  disabled={isSaving}
                  placeholder="Remote, Hybrid, On-site..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                />
              ) : (
                <p className="text-sm text-slate-400">
                  {profile.work_mode || "Not provided yet"}
                </p>
              )}
            </div>

            {isEditing && (
              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={saveProfile}
                  disabled={isSaving}
                  className="flex-1 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-medium hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "Save Changes"}
                </button>

                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={isSaving}
                  className="rounded-lg border border-slate-700 px-3 py-2.5 text-sm hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            )}

            {!isEditing && (
              <p className="mt-5 text-xs leading-5 text-slate-500">
                Your profile is updated as you share information with JobPilot
                AI. You can also edit and correct these details.
              </p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
