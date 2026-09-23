// Compiles resume/Hill_Sudani_Resume.tex into public/Hill-Sudani-Resume.pdf.
//
// Needs Tectonic (https://tectonic-typesetting.github.io), a self-contained
// LaTeX engine: put `tectonic` on PATH, or point TECTONIC at the binary.
//
// It also records the SHA-256 of the source it compiled in
// resume/built-from.sha256. The test suite compares that against the current
// .tex, so the PDF the site serves can never silently lag behind a corrected
// source — the failure mode that let the old resume keep saying "11%" after
// the site had been fixed to 10.4%.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "resume", "Hill_Sudani_Resume.tex");
const target = path.join(root, "public", "Hill-Sudani-Resume.pdf");
const stamp = path.join(root, "resume", "built-from.sha256");
const tectonic = process.env.TECTONIC || "tectonic";

const out = mkdtempSync(path.join(tmpdir(), "resume-"));
try {
  execFileSync(tectonic, ["-X", "compile", source, "--outdir", out], { stdio: "inherit" });
  copyFileSync(path.join(out, "Hill_Sudani_Resume.pdf"), target);
} catch (error) {
  if (error.code === "ENOENT") {
    console.error(
      `Could not run "${tectonic}". Install Tectonic, or set TECTONIC to its path.`,
    );
    process.exit(1);
  }
  throw error;
} finally {
  rmSync(out, { recursive: true, force: true });
}

// Line endings normalised first: git on Windows may check the file out with
// CRLF, which would change the hash without changing a word of the resume.
const text = readFileSync(source, "utf8").replace(/\r\n/g, "\n");
const hash = createHash("sha256").update(text).digest("hex");
writeFileSync(stamp, `${hash}\n`);
console.log(`resume -> public/Hill-Sudani-Resume.pdf (source ${hash.slice(0, 12)})`);
