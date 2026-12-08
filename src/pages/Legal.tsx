import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { Button } from "@/components/ui/button";

interface LegalSection {
  id: string;
  number: string;
  title: string;
  body: string[];
}

function LegalLayout({
  eyebrow,
  title,
  summary,
  effectiveDate,
  activeSlug,
  sections,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  effectiveDate: string;
  activeSlug: "privacy" | "terms" | "refunds";
  sections: LegalSection[];
}) {
  return (
    <div className="min-h-screen bg-cream text-navy-950">
      <SiteHeader />

      <header className="border-b border-navy-900/10 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-forest-700">
              {eyebrow}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-2 border-navy-900/20 bg-white text-navy-900 hover:bg-cream print:hidden"
            >
              <Printer className="h-3.5 w-3.5" />
              Print document
            </Button>
          </div>

          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-navy-900/75">
            {summary}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-navy-900/10 pt-5 text-xs text-navy-900/60">
            <span>
              <strong className="font-semibold text-navy-900">Publisher:</strong> Veldt Analytics (South Africa)
            </span>
            <span>
              <strong className="font-semibold text-navy-900">Effective date:</strong> {effectiveDate}
            </span>
            <span>
              <strong className="font-semibold text-navy-900">Enquiries:</strong>{" "}
              <a href="mailto:contact@veldtanalytics.com" className="text-forest-700 underline underline-offset-2 hover:text-navy-950">
                contact@veldtanalytics.com
              </a>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Desktop Jump-Link Index Rail */}
          <aside className="hidden lg:block print:hidden">
            <div className="sticky top-24 space-y-8">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-navy-900/50">
                  Contents
                </p>
                <nav aria-label="Document sections" className="mt-3 space-y-1.5 border-t border-navy-900/10 pt-3">
                  {sections.map((s) => (
                    <a
                      key={s.id}
                      href={`#${s.id}`}
                      className="flex items-baseline gap-2 py-1 text-xs text-navy-900/70 transition-colors hover:text-navy-950"
                    >
                      <span className="font-mono text-[10px] text-forest-700">{s.number}</span>
                      <span className="leading-snug">{s.title}</span>
                    </a>
                  ))}
                </nav>
              </div>

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-navy-900/50">
                  Legal Library
                </p>
                <nav aria-label="Legal documents" className="mt-3 flex flex-col gap-1.5 border-t border-navy-900/10 pt-3 text-xs">
                  <Link
                    to="/privacy"
                    className={
                      activeSlug === "privacy"
                        ? "font-semibold text-navy-950 underline decoration-mint-500 decoration-2 underline-offset-4"
                        : "text-navy-900/70 hover:text-navy-950"
                    }
                  >
                    Privacy &amp; POPIA Notice
                  </Link>
                  <Link
                    to="/terms"
                    className={
                      activeSlug === "terms"
                        ? "font-semibold text-navy-950 underline decoration-mint-500 decoration-2 underline-offset-4"
                        : "text-navy-900/70 hover:text-navy-950"
                    }
                  >
                    Terms of Service
                  </Link>
                  <Link
                    to="/refunds"
                    className={
                      activeSlug === "refunds"
                        ? "font-semibold text-navy-950 underline decoration-mint-500 decoration-2 underline-offset-4"
                        : "text-navy-900/70 hover:text-navy-950"
                    }
                  >
                    Refund &amp; Cancellation Policy
                  </Link>
                </nav>
              </div>
            </div>
          </aside>

          {/* Main Prose Column */}
          <article className="max-w-3xl divide-y divide-navy-900/10">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24 py-8 first:pt-0 last:pb-0">
                <h2 className="flex items-baseline gap-3 text-xl font-bold tracking-tight text-navy-950 sm:text-2xl">
                  <span className="font-mono text-sm font-semibold text-forest-700">{s.number}.</span>
                  <span>{s.title}</span>
                </h2>
                <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-navy-900/80">
                  {s.body.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}

            <section className="pt-8">
              <div className="rounded-lg border border-navy-900/15 bg-white p-6 text-sm text-navy-900/80">
                <p className="font-semibold text-navy-950">Questions or formal requests</p>
                <p className="mt-1.5 leading-relaxed">
                  For privacy enquiries, POPIA access or correction requests, school record updates, or billing queries, write to{" "}
                  <a href="mailto:contact@veldtanalytics.com" className="font-medium text-forest-700 underline underline-offset-2">
                    contact@veldtanalytics.com
                  </a>
                  . We respond to all verified requests within five South African business days.
                </p>
              </div>
            </section>
          </article>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "popia-commitment",
    number: "01",
    title: "POPIA Commitment & Responsible Party",
    body: [
      "Veldt Analytics operates Veldt Polo as a South African schools water polo fixtures, scoring, standings, and analytics platform. We process personal information in accordance with the Protection of Personal Information Act 4 of 2013 (POPIA) and applicable South African regulations.",
      "Veldt Analytics is the responsible party for account, billing, and operational data collected directly through this website. Participating schools and tournament organisers remain responsible for the initial accuracy of official fixture lists and team sheets submitted to the platform.",
    ],
  },
  {
    id: "information-collected",
    number: "02",
    title: "Information We Collect",
    body: [
      "Account Information: When you register or sign in, we collect your name, email address, role assignment (such as supporter, coach, analyst, scorekeeper, or administrator), and affiliated school if applicable. Passwords are managed and hashed exclusively by Supabase Authentication — we never store plaintext passwords.",
      "Transaction Records: When you unlock a Match Report or Pass via Paystack, we record the transaction reference, item tier, ZAR amount, currency, purchase timestamp, expiry date, and payment status. Full card numbers and CVV codes are handled directly by Paystack and never touch Veldt Polo servers.",
      "Match & Competition Records: Official water polo fixtures, pool standings, period scores, cap numbers, event logs (goals, exclusions, timeouts, cards), and editorial match bulletins published for participating South African schools.",
    ],
  },
  {
    id: "minor-athletes",
    number: "03",
    title: "School & Minor Athlete Match Data",
    body: [
      "We recognise that high school water polo participants are typically under the age of 18 and that POPIA applies heightened care to children's personal information. Veldt Polo limits public competition records to legitimate sporting information: school name, team division, cap number, match appearance, and match-event statistics.",
      "We do not publish home addresses, personal phone numbers, email addresses, ID numbers, medical notes, or private contact details of learners. Parents, legal guardians, or school directors of sport may request anonymisation (displaying cap number only) or correction of any learner's record at any time by emailing contact@veldtanalytics.com.",
    ],
  },
  {
    id: "purpose-of-processing",
    number: "04",
    title: "How We Use Personal Information",
    body: [
      "We use personal information strictly to authenticate your account, verify and deliver paid Paystack passes, synchronise live match scores and standings, provide role-gated coaching and administration tools, maintain audit logs for match verification integrity, and respond to support or data-correction requests.",
      "We do not sell, rent, or broker personal information to third-party advertisers or data aggregators.",
    ],
  },
  {
    id: "processors-security",
    number: "05",
    title: "Service Providers & Security Safeguards",
    body: [
      "We rely on trusted infrastructure partners bound by contractual security obligations: Supabase (database hosting, Row Level Security, and user authentication), Paystack South Africa (PCI-DSS compliant ZAR card and EFT payment processing), and Google Cloud (application hosting and server-side tactical report compilation).",
      "All network traffic is encrypted over HTTPS/TLS. Administrative consoles, scorekeeper writes, and payment verification routes require verified authentication tokens and server-side role checks. Paystack webhooks are verified cryptographically via HMAC-SHA512 signatures.",
    ],
  },
  {
    id: "retention-rights",
    number: "06",
    title: "Data Retention & Your Rights Under POPIA",
    body: [
      "Account records are retained for as long as your account remains active or as required to resolve disputes. Verified payment records are retained for five years in accordance with South African tax and accounting obligations. Historical school fixture results and team scores are preserved as part of the public sporting archive.",
      "Under POPIA, you have the right to request confirmation of what personal information we hold about you, request correction or deletion of inaccurate or unnecessary records, object to processing where appropriate, and lodge a complaint with the Information Regulator of South Africa (inforegulator.org.za) if you believe your rights have not been respected.",
    ],
  },
];

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "acceptance",
    number: "01",
    title: "Acceptance of Terms",
    body: [
      "By accessing or using Veldt Polo (operated by Veldt Analytics), you agree to be bound by these Terms of Service and our Privacy & POPIA Notice. If you are registering on behalf of a school, tournament committee, or coaching department, you confirm that you have authority to bind that organisation.",
    ],
  },
  {
    id: "accounts-roles",
    number: "02",
    title: "Accounts, Roles & Access Integrity",
    body: [
      "Certain features — including unlocking paid match reports, Coach Tactical Suite tools, live pool-deck scorekeeping, and tournament administration — require a registered account. You are responsible for keeping your sign-in credentials confidential and must notify us immediately of any unauthorised account use.",
      "Elevated roles (Scorekeeper, Coach, Analyst, Tournament Admin, and Veldt Admin) are granted solely to authorised school or competition officials. Sharing privileged login details or submitting knowingly false match scores or event logs may result in immediate suspension.",
    ],
  },
  {
    id: "passes-pricing",
    number: "03",
    title: "Digital Passes & ZAR Pricing",
    body: [
      "All paid products on Veldt Polo are denominated in South African Rand (ZAR) and processed through Paystack South Africa. Current standard tiers are: Individual Match Report (R49 once-off per fixture), Tournament Pass (R99 once-off per tournament), Monthly All-Access Pass (R199 per 31-day period), Coach Tactical Pass (R249 per 31-day period), and National Season Pass (R499 for the 2026 competition season).",
      "Entitlements are activated only after server-side confirmation from Paystack that the transaction succeeded for the exact expected ZAR amount. We reserve the right to update future pricing with reasonable advance notice; active passes remain honoured for the remainder of their paid term.",
    ],
  },
  {
    id: "match-data",
    number: "04",
    title: "Accuracy of Live Scores & Official Records",
    body: [
      "Live scores and play-by-play events captured poolside are provisional until marked verified by the officiating scorekeeper or tournament administrator. While Veldt Analytics works closely with participating schools to ensure accuracy, official tournament committee sign-off remains the final authority in any competition dispute.",
    ],
  },
  {
    id: "acceptable-use",
    number: "05",
    title: "Permitted Use & Intellectual Property",
    body: [
      "All platform software, design systems, rating calculations, tactical report layouts, and editorial content published by Veldt Analytics remain our intellectual property or that of our licensors. Paid PDF scoresheets and tactical dossiers may be printed or shared internally within your school or family for personal or coaching use.",
      "Automated scraping, bulk redistribution of paid reports, reverse-engineering of API endpoints, or commercial resale of Veldt Polo data without prior written consent is strictly prohibited.",
    ],
  },
  {
    id: "governing-law",
    number: "06",
    title: "Limitation of Liability & Governing Law",
    body: [
      "Veldt Polo is provided on an 'as available' basis. To the fullest extent permitted by the South African Consumer Protection Act 68 of 2008 and applicable law, Veldt Analytics is not liable for indirect or consequential losses arising from temporary connectivity interruptions poolside, third-party payment gateway downtime, or delayed fixture updates.",
      "These Terms are governed by the laws of the Republic of South Africa.",
    ],
  },
];

const REFUND_SECTIONS: LegalSection[] = [
  {
    id: "overview",
    number: "01",
    title: "General Approach to Digital Passes",
    body: [
      "Veldt Polo delivers immediate digital access to verified match dossiers, event timelines, and tactical analytics once Paystack confirms your payment. This policy explains when refunds are issued and how monthly passes are cancelled, in line with South Africa's Consumer Protection Act (CPA) and Electronic Communications and Transactions Act (ECTA).",
    ],
  },
  {
    id: "once-off-reports",
    number: "02",
    title: "Individual Match Reports (R49) & Tournament Passes (R99)",
    body: [
      "Individual Match Reports (R49) and Tournament Passes (R99) unlock immediately upon payment verification. Because digital content is delivered instantaneously, once-off purchases are generally non-refundable once accessed.",
      "However, we will issue a full refund or pass credit without hesitation if: (a) you were charged more than once for the same fixture or tournament due to a duplicate payment; (b) a fixture you unlocked is abandoned, cancelled, or contains no event log despite being advertised as captured; or (c) a technical fault prevented your verified pass from unlocking within 24 hours of reporting it.",
    ],
  },
  {
    id: "monthly-passes",
    number: "03",
    title: "Monthly All-Access (R199) & Coach Tactical Passes (R249)",
    body: [
      "Monthly passes provide 31 days of access from the verified payment timestamp. If you wish to cancel a monthly pass, email contact@veldtanalytics.com with your account email and Paystack reference before the next billing cycle — your access continues until the end of the current 31-day period with no cancellation fee.",
      "If you purchased a monthly pass in error and have not yet accessed paid match dossiers or tactical scouting reports, contact us within 7 calendar days of purchase for a full refund.",
    ],
  },
  {
    id: "season-pass",
    number: "04",
    title: "National Season Pass (R499)",
    body: [
      "National Season Passes cover the full 2026 South African schools water polo calendar. Full refunds are available within 7 calendar days of purchase provided no bulk exports or full-season tactical downloads have been consumed. After 7 days, refunds are evaluated pro-rata only in the event of prolonged platform unavailability.",
    ],
  },
  {
    id: "how-to-request",
    number: "05",
    title: "How to Request a Refund & Processing Times",
    body: [
      "To request a refund or report a billing discrepancy, email contact@veldtanalytics.com with your account email address, the Paystack transaction reference (starting with VP_), the date of charge, and a short description of the issue.",
      "Approved refunds are submitted back through Paystack to your original payment method (card or EFT account). Depending on your South African bank, funds typically reflect within 5 to 10 business days.",
    ],
  },
];

export function PrivacyPolicy() {
  return (
    <LegalLayout
      eyebrow="Legal · POPIA Compliance"
      title="Privacy Policy & POPIA Notice"
      summary="How Veldt Analytics collects, safeguards, and governs personal information, payment records, and school water polo match data in South Africa."
      effectiveDate="1 January 2026"
      activeSlug="privacy"
      sections={PRIVACY_SECTIONS}
    />
  );
}

export function TermsOfService() {
  return (
    <LegalLayout
      eyebrow="Legal · Platform Terms"
      title="Terms of Service"
      summary="Rules governing public viewing, registered accounts, scorekeeper and school official access, ZAR digital passes, and competition records on Veldt Polo."
      effectiveDate="1 January 2026"
      activeSlug="terms"
      sections={TERMS_SECTIONS}
    />
  );
}

export function RefundPolicy() {
  return (
    <LegalLayout
      eyebrow="Legal · Billing & Passes"
      title="Refund & Cancellation Policy"
      summary="Clear terms for refunds, duplicate charges, cancellations, and Paystack processing timelines across all Veldt Polo ZAR passes and match reports."
      effectiveDate="1 January 2026"
      activeSlug="refunds"
      sections={REFUND_SECTIONS}
    />
  );
}
