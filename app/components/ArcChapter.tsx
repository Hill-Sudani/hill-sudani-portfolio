"use client";

import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { projectLinks, type Project } from "../data/projects";
import { useMotionTokens } from "../hooks/useMotionTokens";
import { EvidenceVisual } from "./EvidenceVisual";
import { TiltCard } from "./Interactive";
import { MetricRow } from "./Metric";
import { Reveal, RevealGroup } from "./Reveal";

const HANDOFF_KIND: Record<string, string> = {
  "shared code": "Shared code — verified by SHA-256 provenance",
  method: "Method transferred, code did not",
  question: "Question handed forward",
};

/**
 * The site's central claim is that every number is checkable, so each project
 * ends with where to check it: the code, the write-up, the verify script, and
 * the run's own figure where one exists. Without these the claim was an
 * invitation with no address.
 */
export function ProjectLinks({ slug, title }: { slug: Project["slug"]; title: string }) {
  const links = projectLinks(slug);
  return (
    <nav aria-label={`${title}: code and write-up`} className="project-links">
      {[
        ["Code", links.code],
        ["Write-up", links.writeup],
        ["verify.py", links.verify],
        ...(links.figure ? [[`Figure: ${links.figure.label}`, links.figure.href]] : []),
      ].map(([label, href]) => (
        <a href={href} key={label} rel="noreferrer" target="_blank">
          <span>{label}</span>
          <ArrowUpRight aria-hidden="true" size={13} weight="bold" />
        </a>
      ))}
    </nav>
  );
}

export function ArcChapter({ project }: { project: Project }) {
  const ref = useRef<HTMLElement>(null);
  const { reduced, parallax } = useMotionTokens();

  // PARALLAX (§4.6): media drifts against the copy at the `mid` ratio. Text
  // layers are never parallaxed against each other.
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const drift = useTransform(
    scrollYProgress,
    [0, 1],
    [40 * (1 - parallax.mid) * 10, -40 * (1 - parallax.mid) * 10],
  );

  return (
    <article className="arc-chapter" id={project.slug} ref={ref}>
      <RevealGroup className="arc-chapter-grid" childCount={6}>
        <div className="arc-chapter-copy">
          <Reveal kind="sm" className="arc-chapter-index">
            <span className="arc-index-num">
              {String(project.arcIndex).padStart(2, "0")}
            </span>
            <span className="arc-index-rule" aria-hidden="true" />
            <span>{project.field}</span>
            <span className="meta-pair">
              <span aria-hidden="true" className="dot" />
              <span>{project.year}</span>
            </span>
          </Reveal>

          <Reveal kind="sm" className="arc-chapter-question">
            <span>The question</span>
            <p>{project.question}</p>
          </Reveal>

          <Reveal kind="display" as="h3" className="arc-chapter-title">
            {project.title}
          </Reveal>

          <Reveal className="arc-chapter-summary">
            <p>{project.summary}</p>
          </Reveal>

          <Reveal className="arc-chapter-finding">
            <span className="arc-finding-label">The result that mattered</span>
            <p>{project.finding}</p>
          </Reveal>

          <Reveal>
            <MetricRow metrics={project.metrics} />
          </Reveal>

          <Reveal kind="sm">
            <ul className="tech-list" aria-label={`${project.title} stack`}>
              {project.tech.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Reveal>

          <Reveal kind="sm">
            <ProjectLinks slug={project.slug} title={project.title} />
          </Reveal>
        </div>

        <Reveal className="arc-chapter-visual">
          <motion.div style={reduced ? undefined : { y: drift }}>
            <TiltCard data-cursor="media">
              <EvidenceVisual slug={project.slug} />
            </TiltCard>
          </motion.div>
        </Reveal>
      </RevealGroup>

      {project.handoff && (
        <RevealGroup className="handoff" childCount={2} amount={0.35}>
          <Reveal kind="sm" className="handoff-kind">
            <ArrowRight aria-hidden="true" size={14} weight="bold" />
            <span>{HANDOFF_KIND[project.handoff.kind]}</span>
          </Reveal>
          <Reveal className="handoff-text">
            <p>{project.handoff.text}</p>
          </Reveal>
        </RevealGroup>
      )}
    </article>
  );
}
