"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { A360_CYBERSECURITY_ESTIMATE_EVENT } from "@/lib/prospects/a360-draft-store";
import { A360ServiceIcon } from "./a360-service-icon";
import styles from "./a360-cybersecurity-presentation.module.css";

const slides = [
  {
    tab: "Overview",
    title: "Cybersecurity with Advantage 360",
    intro: "Protect the computers your team works on, the network they connect to, and the information they share. We’ll walk through how those protections fit together and what we’d scope for your organization.",
    points: [
      { icon: "workstations", title: "Computers", detail: "Keep covered devices patched and watch for unusual activity." },
      { icon: "software", title: "Email and staff", detail: "Protect sign-ins and sensitive messages. Give staff a clear way to flag a suspicious request." },
      { icon: "network", title: "Office network", detail: "Manage the equipment and settings that connect your team, guests, and devices." },
    ],
  },
  {
    tab: "Devices",
    title: "Spot unusual activity early",
    intro: "A suspicious program can look ordinary at first. Endpoint protection watches what it does, and security analysts can investigate when the activity looks concerning.",
    points: [
      { icon: "workstations", title: "Managed endpoint protection", lead: "Watch what a program does.", detail: "Managed antivirus and endpoint detection and response (EDR) monitor covered workstations. Routine updates close known gaps." },
      { icon: "security", title: "AI-assisted detection", lead: "Surface unusual patterns.", detail: "Detection tools can use AI to flag a pattern such as unexpected changes to many files. Analysts review the activity in context." },
      { icon: "support", title: "24/7 security monitoring", lead: "Put people behind the alerts.", detail: "Security monitoring and human threat response are part of the managed service. We'll review what's covered and who to contact during an incident." },
    ],
    question: "If a computer starts behaving strangely after hours, who sees it and who responds?",
  },
  {
    tab: "Email",
    title: "Protect the inbox and what leaves it",
    intro: "A convincing invoice, password reset, or shared document can look like routine work. Email safeguards help with what comes in, who can sign in, and how sensitive messages go out.",
    points: [
      { icon: "software", title: "Phishing protection", detail: "Review how your email service filters suspicious messages, links, and attachments, and how staff report anything that slips through." },
      { icon: "security", title: "Multifactor authentication", detail: "Require an extra sign-in check for email and cloud accounts. We’ll review the available options for your platform." },
      { icon: "guidance", title: "Encrypted email", detail: "Use an approved encrypted delivery method for sensitive messages. We’ll confirm who needs it, how recipients open messages, and what licensing is required." },
    ],
    question: "How does your team send sensitive information or verify a request to change payment details?",
  },
  {
    tab: "Training",
    title: "Give people a plan when a message feels off",
    intro: "Short, recurring cybersecurity training gives staff a chance to practice before they face a real request. It also helps new hires learn where to report something quickly.",
    points: [
      { icon: "guidance", title: "Pause", detail: "Slow down when a message asks for a password, payment, or urgent change to a normal process." },
      { icon: "software", title: "Verify", detail: "Confirm the request using a phone number or a contact you already know." },
      { icon: "support", title: "Report", detail: "Use the agreed reporting channel. Tell IT promptly if anyone clicked a link or entered details." },
    ],
    question: "Would a new employee know how to report a suspicious message on their first day?",
  },
  {
    tab: "Network",
    title: "Give staff, guests, and equipment the access they need",
    intro: "Advantage can supply and manage firewalls, Wi-Fi access points, and smart switches sized for your locations. The quote identifies which equipment and services you need.",
    points: [
      { icon: "security", title: "Managed firewall", detail: "Controls traffic entering and leaving the network. We review firewall rules and remote access and keep covered equipment updated." },
      { icon: "network", title: "Secure Wi-Fi access points", detail: "Provide encrypted Wi-Fi and separate guest access from staff systems. We plan coverage around how the office is used." },
      { icon: "server", title: "Smart switches", detail: "Connect wired equipment and help separate systems, such as staff computers and phones, where the office needs it." },
    ],
    question: "Can a guest on your Wi-Fi reach a printer or another device your staff uses?",
  },
  {
    tab: "Quote",
    title: "Build an Advantage 360 plan for your office",
    intro: "We’ll confirm the number of locations and devices, what’s already in place, and where you need more coverage. Then we can price the right setup for your team.",
    points: [
      { icon: "security", title: "Managed service", detail: "Covered endpoints, patching, 24/7 security monitoring and response, and management of covered network equipment." },
      { icon: "software", title: "Options to confirm", detail: "Email protection, encrypted email, awareness training, and any licenses your team needs." },
      { icon: "onsite", title: "Scope the quote", detail: "Confirm equipment, onboarding, subscriptions, and project work. The final quote shows the monthly services and any separate costs." },
    ],
  },
] as const;

type Point = { title: string; icon: ComponentProps<typeof A360ServiceIcon>["service"]; detail: string };

function PointIcon({ icon }: { icon: Point["icon"] }) {
  return <span className={styles.icon}><A360ServiceIcon service={icon} /></span>;
}

export function DeviceCards({ points }: { points: readonly (Point & { lead?: string })[] }) {
  const [flipped, setFlipped] = useState<string | null>(null);
  return <div className={styles.flipGrid}>
    {points.map(({ icon, title, lead, detail }) => {
      const open = flipped === title;
      return <div className={styles.flipWrapper} key={title}>
        <button type="button" className={styles.flipCard} aria-label={title} aria-pressed={open}
          onClick={() => setFlipped(open ? null : title)}>
          <span className={styles.flipInner}>
            <span className={styles.front} aria-hidden={open}>
              <PointIcon icon={icon} />
              <strong>{title}</strong>
              <span>{lead}</span>
              <small>See how it works <span aria-hidden="true">↻</span></small>
            </span>
            <span className={styles.back} aria-hidden={!open}>
              <strong>{title}</strong>
              <span>{detail}</span>
              <small>Back <span aria-hidden="true">↻</span></small>
            </span>
          </span>
        </button>
        <span className={styles.srOnly} role="status">{open ? detail : ""}</span>
      </div>;
    })}
  </div>;
}

export function TopicExplorer({ kind, points, labels }: { kind: "email" | "training" | "network"; points: readonly Point[]; labels?: string[] }) {
  const [selected, setSelected] = useState(0);
  const point = points[selected];
  const notes = labels ?? (kind === "email" ? ["Incoming messages", "Account access", "Outgoing messages"]
    : kind === "network" ? ["Internet edge", "Wireless", "Wired"] : null);

  return <div className={styles.explorer} data-kind={kind}>
    {kind === "training" && <div className={styles.scenario}>
      <span>Practice scenario</span>
      <p>A familiar vendor emails with new bank details and asks you to pay today.</p>
    </div>}
    <div className={styles.choices} role="group" aria-label={`${kind === "training" ? "Practice" : kind === "email" ? "Email" : "Network"} topics`}>
      {points.map(({ icon, title }, position) => <button key={title} type="button" aria-pressed={position === selected} onClick={() => setSelected(position)}>
        <PointIcon icon={icon} />
        <span>{notes && <small>{notes[position]}</small>}{title}</span>
      </button>)}
    </div>
    <div className={styles.detail} aria-live="polite">
      {kind !== "training" && <PointIcon icon={point.icon} />}
      <div><h2>{point.title}</h2><p>{point.detail}</p></div>
    </div>
  </div>;
}

export function A360CybersecurityPresentation() {
  const [index, setIndex] = useState(0);
  const stage = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const slide = slides[index];
  const last = index === slides.length - 1;

  useEffect(() => {
    heading.current?.focus();
  }, [index]);

  const navigate = (next: number) => {
    setIndex(Math.min(slides.length - 1, Math.max(0, next)));
    stage.current?.scrollTo({ top: 0 });
  };

  function handleKey(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") router.push("/generator/");
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      navigate(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  }

  return <section className={styles.deck} aria-label="Advantage 360 Cybersecurity presentation" onKeyDown={handleKey}>
    <header className={styles.top}>
      <div className={styles.brand}><img src="/advantage-mark.png" alt="" /><img src="/advantage-wordmark-no-a.png" alt="Advantage Technologies" /></div>
      <nav aria-label="Cybersecurity presentation slides" className={styles.nav}>
        {slides.map(({ tab }, position) => <button type="button" key={tab} aria-current={index === position ? "step" : undefined} onClick={() => navigate(position)}>{tab}</button>)}
      </nav>
      <Link className={styles.close} href="/generator/">Close</Link>
    </header>
    <article ref={stage} className={styles.stage} data-slide={slide.tab.toLowerCase()}>
      <div className={styles.slide} key={slide.tab}>
        <div className={styles.lead}>
          {index > 0 && <p className={styles.eyebrow}>{slide.tab}</p>}
          <h1 ref={heading} tabIndex={-1}>{slide.title}</h1>
          <p className={styles.intro}>{slide.intro}</p>
          {last && <button className={styles.quote} type="button" onClick={() => window.dispatchEvent(new Event(A360_CYBERSECURITY_ESTIMATE_EVENT))}>Start an A360 estimate <span aria-hidden="true">→</span></button>}
        </div>
        {(slide.tab === "Overview" || slide.tab === "Quote") && <div className={styles.stack}>
          {slide.points.map(({ icon, title, detail }) => <section key={title}>
            <PointIcon icon={icon} />
            <div><h2>{title}</h2><p>{detail}</p></div>
          </section>)}
        </div>}
        {slide.tab === "Devices" && <DeviceCards points={slide.points} />}
        {slide.tab === "Email" && <TopicExplorer kind="email" points={slide.points} />}
        {slide.tab === "Training" && <TopicExplorer kind="training" points={slide.points} />}
        {slide.tab === "Network" && <TopicExplorer kind="network" points={slide.points} />}
        {"question" in slide && <p className={styles.question}>{slide.question}</p>}
      </div>
    </article>
    <footer className={styles.footer}>
      <span>Slide {index + 1} of {slides.length}</span>
      <div>
        <button type="button" disabled={!index} onClick={() => navigate(index - 1)}>Back</button>
        <button type="button" disabled={last} onClick={() => navigate(index + 1)}>Next <span aria-hidden="true">→</span></button>
      </div>
    </footer>
  </section>;
}
