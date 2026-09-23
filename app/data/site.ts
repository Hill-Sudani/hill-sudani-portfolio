import type { Project } from "./projects";

export const siteConfig = {
  name: "Hill Sudani",
  resumeHref: "/Hill-Sudani-Resume.pdf",
  links: [
    { label: "Email", href: "mailto:hsudani@asu.edu" },
    { label: "GitHub", href: "https://github.com/Hill-Sudani" },
    {
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/hill-sudani-07614038a/",
    },
  ],
} as const;

/**
 * Kept in step with resume/Hill_Sudani_Resume.tex — the resume-consistency
 * test fails if a role here and a role there disagree on title or dates.
 */
export const experience: {
  title: string;
  org: string;
  when: string;
  points: string[];
  system?: {
    /** Measured, not remembered: Lighthouse performance, desktop preset,
        median of three runs on 2026-09-23 (97, 97, 95). Mobile median was 65. */
    score: string;
    scoreLabel: string;
    flow: string[];
    href: string;
  };
}[] = [
  {
    title: "Software Developer (Contract)",
    org: "Shreedhar Group",
    when: "April 2025 – June 2025",
    points: [
      "Shipped the company's production Next.js site, with an integrated Grok API chatbot.",
      "Built the lead pipeline behind it: contact form to CRM to WhatsApp through a self-hosted N8N instance on Oracle Cloud, behind rate-limiting Vercel middleware, with Claude API lead qualification.",
    ],
    system: {
      score: "97",
      scoreLabel: "Lighthouse performance, desktop · median of 3 runs, Sep 2026",
      flow: ["Contact form", "CRM", "WhatsApp"],
      href: "https://shreedhargroup.vercel.app",
    },
  },
  {
    title: "Mathematics Tutor",
    org: "FSE PULSE Tutoring Centers, ASU",
    when: "May 2026 – Present",
    points: [
      "Tutor Calculus I and II, precalculus, and applied linear algebra for engineering students, working through derivations rather than memorized procedures.",
    ],
  },
];

/**
 * What each verify.py actually checks — from ECOSYSTEM.md, not paraphrased
 * upward. They are deliberately not all the same kind of check, and the page
 * says so rather than implying five identical guarantees.
 */
export const verifyChecks: { slug: Project["slug"]; does: string }[] = [
  {
    slug: "nn-from-scratch",
    does: "Reloads the saved weights and rebuilds the confusion matrix cell by cell.",
  },
  {
    slug: "cuda-matmul",
    does: "Checks the four files taken from project 1 against SHA-256 hashes recorded before the work began, and recomputes the reported numbers. GPU timings are pinned by hash, not re-timed.",
  },
  {
    slug: "induction-heads",
    does: "Re-runs all four analyses from the stored checkpoints and matches them bit for bit.",
  },
  {
    slug: "qlora-finetuning",
    does: "A different kind of check: five behavioural tests that catch silent training failures, from adapters that never moved off their zero init to runs that quietly spilled into host RAM.",
  },
  {
    slug: "stat-arb-kalman",
    does: "Re-derives every Sharpe ratio from the daily return streams, then re-renders the write-up from the artifacts and diffs it byte for byte.",
  },
];

export const skillGroups = [
  {
    label: "Languages & tools",
    items: ["Python", "C / C++", "CUDA", "Java", "JavaScript", "Git", "pytest"],
  },
  {
    label: "Machine learning",
    items: [
      "PyTorch",
      "NumPy",
      "pandas",
      "scikit-learn",
      "Hugging Face (transformers, PEFT, bitsandbytes)",
    ],
  },
  {
    label: "Research methods",
    items: [
      "Causal ablation",
      "Cointegration",
      "Kalman filtering",
      "Walk-forward validation",
      "Deflated Sharpe",
      "Permutation testing",
    ],
  },
  {
    label: "Systems",
    items: ["NVIDIA Nsight", "Next.js", "Vercel", "Oracle Cloud", "N8N"],
  },
] as const;
