import {
  CERTIFICATIONS,
  CHAI_TIERS,
  CONNECT_PLATFORMS,
  CREATIVE_PURSUITS,
  EDUCATION,
  EXPERIENCE,
  FEATURED_PROJECTS,
  LANGUAGES,
  NAV,
  SITE,
  STACK,
} from "./site";

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeHref(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderLink(label: string, rawHref: string | undefined): string {
  const safeHref = sanitizeHref(rawHref);
  if (!safeHref) return escapeHtml(label);
  return `<a href="${escapeHtml(safeHref)}">${escapeHtml(label)}</a>`;
}

function normalizeRoutePath(rawPath: string | null | undefined): string {
  if (!rawPath) return "/";
  const cleaned = rawPath.split("?")[0]?.split("#")[0]?.trim() || "/";
  if (cleaned === "/") return "/";
  return cleaned.replace(/\/+$/, "") || "/";
}

function renderExperienceSection(): string {
  const items = EXPERIENCE.map((exp) => {
    const bullets = exp.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("");
    return `
      <article>
        <h3>${escapeHtml(exp.role)} — ${escapeHtml(exp.company)} (${escapeHtml(exp.period)})</h3>
        <p>${escapeHtml(exp.location)} · ${escapeHtml(exp.tag)}</p>
        <p>${escapeHtml(exp.summary)}</p>
        <ul>${bullets}</ul>
        <p>Stack: ${escapeHtml(exp.stack.join(", "))}</p>
      </article>
    `;
  }).join("");

  return `<section><h2>Experience</h2>${items}</section>`;
}

function renderProjectsSection(): string {
  const items = FEATURED_PROJECTS.map((project) => {
    const highlights = project.highlights?.length
      ? `<ul>${project.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}</ul>`
      : "";
    const links = [
      project.liveUrl ? renderLink("Live Demo", project.liveUrl) : "",
      project.githubUrl ? renderLink("GitHub Repository", project.githubUrl) : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return `
      <article>
        <h3>${escapeHtml(project.title)} (${escapeHtml(project.year)}) — ${escapeHtml(project.category)}</h3>
        <p>${escapeHtml(project.tagline)}</p>
        <p>${escapeHtml(project.description)}</p>
        ${highlights}
        <p>Technologies: ${escapeHtml(project.stack.join(", "))}</p>
        ${links ? `<p>${links}</p>` : ""}
      </article>
    `;
  }).join("");

  return `<section><h2>Featured Projects &amp; Architecture</h2>${items}</section>`;
}

function renderAboutSection(): string {
  const stackItems = STACK.map(
    (group) =>
      `<li><strong>${escapeHtml(group.group)}:</strong> ${escapeHtml(group.items.join(", "))}</li>`,
  ).join("");

  const eduItems = EDUCATION.map(
    (edu) =>
      `<li>${escapeHtml(edu.degree)} — ${escapeHtml(edu.college)} (${escapeHtml(edu.institution)}, ${escapeHtml(edu.period)}, ${escapeHtml(edu.score)})</li>`,
  ).join("");

  const certItems = CERTIFICATIONS.map(
    (cert) =>
      `<li>${escapeHtml(cert.title)} — ${escapeHtml(cert.institution)} (${escapeHtml(cert.period)}): ${escapeHtml(cert.detail)}</li>`,
  ).join("");

  const pursuitItems = CREATIVE_PURSUITS.map(
    (item) =>
      `<li><strong>${escapeHtml(item.title)}:</strong> ${escapeHtml(item.body)} (${renderLink(item.linkLabel, item.href)})</li>`,
  ).join("");

  return `
    <section>
      <h2>About ${escapeHtml(SITE.name)}</h2>
      <p>${escapeHtml(SITE.intro)}</p>
      <p>${escapeHtml(SITE.currently)}</p>
      <h3>Technical Stack</h3>
      <ul>${stackItems}</ul>
      <h3>Education</h3>
      <ul>${eduItems}</ul>
      <h3>Certifications</h3>
      <ul>${certItems}</ul>
      <h3>Creative Pursuits</h3>
      <ul>${pursuitItems}</ul>
      <p>Spoken Languages: ${escapeHtml(LANGUAGES.join(", "))}</p>
    </section>
  `;
}

function renderConnectSection(): string {
  const platforms = CONNECT_PLATFORMS.map(
    (p) =>
      `<li>${renderLink(`${p.name} (${p.handle})`, p.href)} — ${escapeHtml(p.tagline)}</li>`,
  ).join("");

  return `
    <section>
      <h2>Connect with ${escapeHtml(SITE.name)}</h2>
      <p>Email: ${renderLink(SITE.email, `mailto:${SITE.email}`)}</p>
      <p>Phone: ${renderLink(SITE.phone, SITE.phoneHref)}</p>
      <p>Location: ${escapeHtml(SITE.location)}</p>
      <ul>${platforms}</ul>
    </section>
  `;
}

function renderChaiSection(): string {
  const tiers = CHAI_TIERS.map(
    (tier) =>
      `<li><strong>${escapeHtml(tier.name)} (₹${tier.priceInr}):</strong> ${escapeHtml(tier.wittyPitch)}</li>`,
  ).join("");

  return `
    <section>
      <h2>Buy ${escapeHtml(SITE.firstName)} a Chai</h2>
      <p>Virtual Mumbai Roadside Chai Tapri menu (INR):</p>
      <ul>${tiers}</ul>
    </section>
  `;
}

/**
 * Generates strictly bare semantic HTML with zero CSS classes, zero inline styles,
 * zero stylesheet links, and zero scripts so crawlers/CLI agents read text only.
 */
export function renderPlainPortfolioHtml(rawPath: string | null | undefined): string {
  const pathname = normalizeRoutePath(rawPath);

  const navLinks = NAV.map((item) => `<li>${renderLink(item.label, item.href)}</li>`).join("");
  const socialLinks = SITE.socials.map((s) => `<li>${renderLink(s.label, s.href)}</li>`).join("");

  let pageTitle = `${SITE.name} — ${SITE.role}`;
  let sections = "";

  if (pathname === "/work") {
    pageTitle = `Work & Projects — ${SITE.name}`;
    sections = renderProjectsSection() + renderExperienceSection();
  } else if (pathname === "/about") {
    pageTitle = `About — ${SITE.name}`;
    sections = renderAboutSection() + renderExperienceSection();
  } else if (pathname === "/connect" || pathname === "/contact") {
    pageTitle = `Connect — ${SITE.name}`;
    sections = renderConnectSection();
  } else if (pathname === "/chai") {
    pageTitle = `Buy Me a Chai — ${SITE.name}`;
    sections = renderChaiSection();
  } else {
    sections =
      renderAboutSection() +
      renderExperienceSection() +
      renderProjectsSection() +
      renderChaiSection() +
      renderConnectSection();
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(SITE.intro)}">
  <meta name="robots" content="noarchive, nosnippet">
</head>
<body>
  <header>
    <h1>${escapeHtml(SITE.name)}</h1>
    <p>${escapeHtml(SITE.role)} · ${escapeHtml(SITE.location)} · ${escapeHtml(SITE.availabilityLabel)}</p>
    <nav aria-label="Primary navigation">
      <ul>${navLinks}</ul>
    </nav>
  </header>
  <main>
    ${sections}
  </main>
  <footer>
    <p>${escapeHtml(SITE.name)} — ${escapeHtml(SITE.location)}</p>
    <p>Resume: ${renderLink("Download Resume PDF", "/api/resume")}</p>
    <ul>${socialLinks}</ul>
  </footer>
</body>
</html>`;
}
