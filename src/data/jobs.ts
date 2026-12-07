// Researched Dec 2026 from public job postings. Requirements change; open the source before applying.

export type Job = {
  company: string;
  role: string;
  location: string;
  asks: string[];
  fit: string;
  fitLevel: 'good' | 'stretch';
  sources: { label: string; url: string }[];
};

export const researchedOn = 'December 2026';

export const jobs: Job[] = [
  {
    company: 'Salesforce',
    role: 'Member of Technical Staff (MTS), Java backend',
    location: 'Hyderabad / Bengaluru',
    asks: [
      '2+ years of Java for API development and integration',
      'Strong OOP, design patterns, software design',
      'Relational databases and SQL (entry-level MTS roles)',
      'Some teams now ask for responsible use of AI tools and prompting',
    ],
    fit: 'Best match today: Java + Spring + ~2.5 years is exactly the MTS bar.',
    fitLevel: 'good',
    sources: [
      { label: 'MTS, Sales Transformation', url: 'https://www.themuse.com/jobs/salesforce/mts-software-engineering-b7c00e' },
      { label: 'Associate MTS', url: 'https://www.electronicsforu.com/career/job-associate-member-technical-staff-salesforce' },
    ],
  },
  {
    company: 'Rippling',
    role: 'Software Engineer I / II (backend-leaning full stack)',
    location: 'Bengaluru, in office 3 days a week',
    asks: [
      'SE I: 1+ years; SE (L5): 1–2 years of backend experience',
      'Solid CS fundamentals (DSA)',
      'Python or Go preferred; Java is accepted on some teams',
      'About 70% backend, plus some React on full-stack teams',
    ],
    fit: 'Experience fits. Gap: Python/Go and some React — the plan treats these as optional extras.',
    fitLevel: 'good',
    sources: [
      { label: 'SE (L5), Integration Platform', url: 'https://peerlist.io/company/rippling/careers/software-engineer-i--integration-platform/jobh8oepbq8lgpqljir7egona7k9nr?page=14' },
      { label: 'SE II, IAM', url: 'https://ats.rippling.com/rippling/jobs/68688777-396b-42db-a7dd-e4c8d19e747c' },
    ],
  },
  {
    company: 'Razorpay',
    role: 'Software Development Engineer (SDE)',
    location: 'Bengaluru, office',
    asks: [
      '2+ years of experience',
      'Strong product design sense',
      'Any of Java, Go, Python, PHP, C++',
      'Some newer roles: LLM frameworks (LangChain etc.) and an active GitHub',
    ],
    fit: 'Good match on experience and Java. Your deployed clinic tracker + GitHub helps here.',
    fitLevel: 'good',
    sources: [
      { label: 'SDE posting', url: 'https://builtin.com/job/software-development-engineer/3580188' },
      { label: 'AI-focused SDE posting', url: 'https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited/jobs/4588228005' },
    ],
  },
  {
    company: 'Databricks',
    role: 'Software Engineer (Backend, SDE 2)',
    location: 'Bengaluru, in office',
    asks: [
      'Java, Scala or Go',
      'SaaS platforms / service-oriented architecture',
      'Developing and operating backend systems',
    ],
    fit: 'Stretch: Java fits, but most Bengaluru backend openings listed are Senior or Staff. Watch for SDE 2 openings after Month 3.',
    fitLevel: 'stretch',
    sources: [
      { label: 'Backend SDE posting', url: 'https://www.databricks.com/company/careers/engineering---pipeline/senior-software-engineer-backend-6709301002?gh_jid=6709301002' },
    ],
  },
  {
    company: 'Atlassian',
    role: 'Backend Software Engineer II',
    location: 'Bengaluru or remote anywhere in India',
    asks: [
      '4+ years building backend applications',
      'Scalable, performant RESTful microservices',
      'Java, Spring, REST; RDBMS (Postgres) or NoSQL (DynamoDB, Cassandra)',
      'Public cloud (AWS / GCP / Azure); monitoring and error reporting',
    ],
    fit: 'Stretch on years (they ask 4+), but the stack is exactly yours and it is remote. Apply anyway with a referral.',
    fitLevel: 'stretch',
    sources: [
      { label: 'Backend SE II (iCIMS)', url: 'https://globalcareers-atlassian.icims.com/jobs/25540/backend-software-engineer%2c-ii/job' },
      { label: 'Backend SE II summary', url: 'https://builtin.com/job/backend-software-engineer-ii/4550655' },
      { label: 'Search Platform SSE', url: 'https://atlassian.com/company/careers/details/18639' },
    ],
  },
];

export type Skill = { skill: string; askedBy: string; weeks: string; priority: 'Must' | 'High' | 'Nice' };

export const skills: Skill[] = [
  { skill: 'DSA + CS fundamentals', askedBy: 'Every company (first rounds); Rippling and Razorpay list it', weeks: 'Weeks 1–12 daily', priority: 'Must' },
  { skill: 'Java, OOP, design patterns', askedBy: 'Salesforce, Atlassian, Databricks', weeks: 'Weeks 1–8', priority: 'Must' },
  { skill: 'REST APIs / microservices', askedBy: 'Atlassian, Salesforce, Rippling (REST/gRPC)', weeks: 'Weeks 2–4', priority: 'Must' },
  { skill: 'SQL + one NoSQL store', askedBy: 'Atlassian, Salesforce', weeks: 'Weeks 3, 9–10', priority: 'Must' },
  { skill: 'System design / distributed systems', askedBy: 'Databricks, Rippling, Atlassian', weeks: 'Weeks 9–12', priority: 'High' },
  { skill: 'Public cloud (AWS)', askedBy: 'Atlassian', weeks: 'Week 9', priority: 'High' },
  { skill: 'Docker + CI/CD', askedBy: 'Atlassian; Rippling (bonus)', weeks: 'Weeks 4–5', priority: 'High' },
  { skill: 'Monitoring and observability', askedBy: 'Atlassian', weeks: 'Week 8', priority: 'High' },
  { skill: 'AI / LLM integration in backends', askedBy: 'Rippling AI Platform, Razorpay, Salesforce', weeks: 'Week 12', priority: 'High' },
  { skill: 'CS fundamentals (OS, DBMS, networks)', askedBy: 'Salesforce and most Indian product companies (theory round)', weeks: 'Theory track, weeks 3–8', priority: 'Must' },
  { skill: 'Microservices + Spring Security', askedBy: 'Backend roles at 2–4 years (Atlassian, Rippling, Razorpay)', weeks: 'Theory track, weeks 9–11', priority: 'High' },
  { skill: 'Testing (JUnit, Mockito, Testcontainers)', askedBy: 'Atlassian, Rippling (well-tested code)', weeks: 'Theory track, week 12', priority: 'High' },
  { skill: 'Kubernetes, Linux, Git, CI/CD', askedBy: 'Atlassian (CI/CD), Rippling (bonus)', weeks: 'Theory track, weeks 12–13', priority: 'High' },
  { skill: 'Python or Go (second language)', askedBy: 'Rippling, Razorpay', weeks: 'Optional, after Week 8', priority: 'Nice' },
  { skill: 'React basics', askedBy: 'Rippling full-stack teams', weeks: 'Optional', priority: 'Nice' },
];

export const market = [
  { text: 'LinkedIn’s Jobs on the Rise 2026 (India) ranks AI Engineer 2nd and Software Engineer 3rd among fastest-growing roles.', source: 'https://pwskills.com/blog/web-development/linkedin-jobs-on-the-rise-india-angle-on-backend-developer-hiring' },
  { text: 'In 70 Hyderabad hiring drives (2026), Java appeared in 31%, DSA in 26% and Spring Boot in 21%.', source: 'https://acciojob.com/blogs/full-stack-development/most-in-demand-full-stack-development-skills-in-hyderabad-in-2026-based-on-51-real-job-descriptions' },
  { text: 'Several 2026 postings (Rippling AI Platform, Razorpay) now ask for backend engineers who can build on LLMs.', source: 'https://ats.rippling.com/rippling/jobs/69b9d52d-c313-4ee1-83be-697d9b4a1a5a' },
];
