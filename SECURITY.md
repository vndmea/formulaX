# Security policy

FormulaX's refactor branch is under active development. Use a reviewed build and a maintained Node.js version for the CLI, MCP server and workspace. The engine range is `>=22.24.0 <23 || >=24.24.0 <25 || >=26.15.0`. CI checks the minimum patch release in each listed line. Use a maintained line and its latest security patch in production. [December 2026 Node.js security release](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

## Content and resource limits

- Persist the LaTeX source and required host metadata. SVG, MathML, OMML, layout and editor state are derived data. [Storage decision](docs/adr/0002-latex-only-formula-storage.md)
- The default LaTeX parser disables the seven trust-gated commands `\href`, `\url`, `\includegraphics`, `\htmlClass`, `\htmlData`, `\htmlId` and `\htmlStyle`. The pure MathML converter reads bounded XML data. It does not resolve external entities, access files or issue network requests. Formula output is serialized with fixed vocabulary and appropriate XML escaping. Browser rendering uses real namespace-aware nodes. Browser fonts configured by the host have their own loading rules.
- MathML and OMML imports cap UTF-8 input at 256 KiB, element depth at 64, scanning and tree size at 8,192 units, and attributes at 32 per element. Annotation and converted LaTeX are subject to a 32 KiB input limit and separate kernel expansion and structure limits. Standalone MathML output is capped at 1 MiB. Standalone SVG uses the byte limit described by its API.
- The application must apply its usual HTML sanitization to entire rich-text documents and to other clipboard inputs. Use a maintained sanitizer, such as DOMPurify with an application-specific allowlist, and retain your application's URL policies and Content Security Policy. The FormulaX XML APIs convert individual formulas.

## Reporting a vulnerability

If the repository offers **Report a vulnerability**, use the private GitHub form. If it is unavailable, open a public issue asking maintainers for a private reporting channel. Leave vulnerability details out of that issue. [GitHub reporting guidance](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)

In the private report, include the package or commit, Node or browser version, impact and a minimal safe reproduction. Exclude secrets, production data and third-party personal data. The maintainers can confirm receipt, evaluate the affected versions and coordinate a fix and disclosure with you.
