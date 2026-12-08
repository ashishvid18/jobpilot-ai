# JobPilot AI 🚀
### Your AI-Powered Career Management Platform

**Discover opportunities. Build stronger resumes. Find your career direction. Track every application.**

JobPilot AI is an AI-powered career management platform designed to simplify the job search journey. It combines intelligent job discovery, AI-assisted resume analysis, personalized job matching, conversational career assistance, and application tracking in one place.

Instead of switching between multiple tools to manage your career, JobPilot AI brings these workflows together.

---

## ✨ Features

### 🤖 AI Career Assistant
- Conversational AI interface for career-related assistance.
- Career profile extraction from conversations.
- Personalized career guidance based on user-provided information.
- Resume upload and AI-assisted analysis.

### 🔍 Intelligent Job Discovery
- Search jobs by role, skills, or company.
- Job-first and company-first search modes.
- Location and posting-date filters.
- Job listings from integrated job providers.
- Latest opportunities displayed first.

### 🎯 Personalized Job Matching
- Compare job requirements with your career profile.
- Identify matching skills and relevant experience.
- Understand why a job may be relevant to your profile.

### 📄 AI Resume Management
- Upload and analyze resumes.
- Review and approve extracted information.
- Build and tailor resumes.
- Maintain resume versions.

### 🔖 Saved Jobs
- Bookmark interesting opportunities.
- View saved opportunities in one place.
- Remove saved jobs whenever needed.

### 📊 Application Tracker
- Add opportunities to your personal application tracker.
- Track application progress.
- Manage statuses: Saved, Applied, Interview, Offer, Rejected, and Withdrawn.
- Keep track of your job-search journey.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User] --> B[Next.js Frontend]
    B --> C[FastAPI Backend]
    B --> D[Supabase Auth]
    B --> E[Supabase Database]
    C --> F[Gemini AI]
    C --> G[Job Providers]
    G --> H[Jooble]
    G --> I[Greenhouse]
    G --> J[Lever]
    E --> K[Career Profiles]
    E --> L[Saved Jobs]
    E --> M[Applications]
    E --> N[Resume Storage]
```

### Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | Python, FastAPI |
| AI Integration | Google Gemini API |
| Database | PostgreSQL (Supabase) |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Job Discovery | Jooble, Greenhouse, Lever |
| Version Control | Git, GitHub |

---

## 📁 Project Structure

```text
jobpilot-ai/
│
├── backend/
│   ├── jobs/
│   │   └── providers/
│   ├── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── app/
│   │   ├── auth/
│   │   ├── jobs/
│   │   ├── saved-jobs/
│   │   ├── applications/
│   │   ├── resume/
│   │   └── resumes/
│   ├── lib/
│   └── package.json
│
├── supabase/
│   └── migrations/
│
├── docs/
├── infrastructure/
└── .gitignore
```

---

## ⚙️ Getting Started

### Prerequisites

- Python 3.13+
- Node.js and npm
- Git
- A Supabase project
- A Google Gemini API key
- Job provider API credentials where required

### 1. Clone the repository

```bash
git clone https://github.com/ashishvid18/jobpilot-ai.git
cd jobpilot-ai
```

### 2. Backend setup

```bash
cd backend

python -m venv venv
```

Activate the virtual environment on Windows:

```cmd
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file using the environment variables required by the backend configuration.

Start the FastAPI server:

```bash
python -m uvicorn main:app --reload --port 8001
```

Backend documentation:

`http://127.0.0.1:8001/docs`

### 3. Frontend setup

Open another terminal:

```bash
cd frontend

npm install
```

Create `.env.local` with your frontend configuration:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8001
```

Start the frontend:

```bash
npm run dev
```

Open:

`http://localhost:3000`

### 4. Database setup

1. Create a Supabase project.
2. Configure Supabase authentication.
3. Apply the SQL migrations in `supabase/migrations/`.
4. Configure the private resume storage bucket and Row Level Security policies.
5. Add the required backend and frontend environment variables.

**Security:** Never commit `.env`, `.env.local`, API keys, service-role keys, or other secrets to GitHub. The frontend should only use appropriately scoped public Supabase credentials.

---

## 🔐 Security and Privacy

JobPilot AI is designed around user-specific career data.

- Supabase authentication.
- User-scoped database access.
- Row Level Security policies.
- Private resume storage.
- Environment-based secret management.

---

## 🛣️ Roadmap

- [x] AI conversational career assistant
- [x] Resume upload and analysis
- [x] Resume builder and tailoring
- [x] Job discovery and search filters
- [x] Personalized job matching
- [x] Saved jobs
- [x] Application tracking
- [ ] Production deployment
- [ ] Expanded job-provider integrations
- [ ] Advanced career analytics
- [ ] Further automation of career workflows

---


## 📸 Product Showcase

### 1. AI Career Assistant
Your conversational career companion.

![AI Career Assistant](docs/images/chatbot.png)

### 2. Intelligent Job Discovery
Search by job role, skills, or company.

![Job Search](docs/images/job-search.png)

![Job Search Results](docs/images/job-results.png)

### 3. Saved Opportunities
Keep interesting jobs bookmarked.

![Saved Jobs](docs/images/saved-jobs.png)

### 4. Application Tracker
Track applications from saved to offer.

![Application Tracker](docs/images/application-tracker.png)

### 5. Resume Intelligence
Analyze and tailor resumes for target roles.

![Resume Intelligence](docs/images/resume-intelligence.png)

### 6. AI Job Match Analyzer
Compare your resume against job requirements.

![Job Match Analyzer](docs/images/job-match-analyzer.png)

### 7. AI Resume Builder
Create resumes using your verified career profile.

![Resume Builder](docs/images/resume-builder.png)

### 8. Authentication
Secure user login and registration.

![Authentication](docs/images/authentication.png)


## 👨‍💻 Author

**Ashish Vidyarthi**

AI & Machine Learning Developer

Interested in building practical AI-powered products that solve real-world problems.

- GitHub: [@ashishvid18](https://github.com/ashishvid18)

---

## ⭐ Support

If you find JobPilot AI interesting, consider giving this repository a star!

Contributions, suggestions, and feedback are welcome.

---

*Built with curiosity, AI, and a passion for making career opportunities more accessible.*