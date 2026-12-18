"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { APP_VERSION } from "@/lib/app-version";
import { ADVANTAGE_360_PILLARS } from "@/lib/advantage-360-pillars";
import { agreementCoverage } from "@/lib/current-a360-coverage";
import { dollars, total, type Agreement } from "@/lib/current-a360";
import { ArrowIcon } from "./icons";

type Props = Agreement & { close: () => void; download: () => void; busy: boolean; error: string };

export function CurrentA360Presentation({ client, lines, close, download, busy, error }: Props) {
  const { cards, hasBdr, recoveryTitle, recovery, timing, description } = agreementCoverage(lines);
  const sections = ["Overview", "Your plan", "Services", ...(hasBdr ? ["Recovery"] : []), "Agreement"];
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState("forward");
  const stage = useRef<HTMLElement>(null);
  const section = sections[index];
  const amount = dollars(total(lines));
  const last = sections.length - 1;
  function go(next: number) {
    if (next < 0 || next > last || next === index) return;
    setDirection(next > index ? "forward" : "backward");
    setIndex(next);
  }
  useEffect(() => {
    stage.current?.scrollTo(0, 0);
    stage.current?.parentElement?.querySelector("nav .active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        go(index + (e.key === "ArrowLeft" ? -1 : 1));
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const heading = (title: string) => <div className="presentation-section-heading">
    <span className="presentation-kicker">Advantage 360 · {client}</span><h2>{title}</h2>
  </div>;
  return <div className="presentation-overlay current-a360" role="dialog" aria-modal="true" aria-label="Advantage 360 presentation">
    <div className="presentation-shell">
      <header className="presentation-topbar">
        <div className="presentation-brand"><img src="/advantage-mark.png" alt="" /><img className="presentation-wordmark" src="/advantage-wordmark-no-a.png" alt="Advantage Technologies" /></div>
        <nav className="presentation-progress-nav" aria-label="Presentation sections" data-section-count={sections.length}
          style={{ "--presentation-progress": (100 * index / last) + "%" } as CSSProperties}>
          {sections.map((name,i) => <button key={name} className={i === index ? "active" : i < index ? "complete" : "upcoming"}
            aria-current={i === index ? "step" : undefined} onClick={() => go(i)}>{name}</button>)}
        </nav>
        <div className="presentation-topbar-actions">
          <button className="presentation-pdf" disabled={busy} onClick={download}>{busy ? "Preparing PDF…" : "Download PDF"}</button>
          <button className="presentation-close" onClick={close}>Close</button>
        </div>
      </header>
      <main ref={stage} className={"presentation-stage presentation-stage-" + ["overview","plan","services","recovery","agreement"][index === last ? 4 : index]} aria-live="polite">
        {error && <p role="alert">{error}</p>}
        <div key={section} className={"presentation-slide-motion motion-" + direction}>
          {section === "Overview" && <div className="presentation-health-cover">
            <div className="health-cover-main">
              <section className="health-cover-intro">
                <span className="presentation-kicker">Prepared for {client}</span>
                <h1>Advantage<br />360</h1>
                <p>How we support your team, protect your systems and keep your office running.</p>
              </section>
              <article className="overall-health-score good">
                <span>Monthly total</span><div><strong>{amount}</strong></div>
                <b>Your agreement</b><small>{lines.length} {lines.length === 1 ? "line item" : "line items"} including any credits</small>
              </article>
              <div className="health-score-card-grid">
                {ADVANTAGE_360_PILLARS.map((pillar,i) => <article key={pillar.key} className={"health-score-card status-only good " + ["security","network","compliance","planning"][i]}>
                  <strong>{pillar.title}</strong><small>{pillar.backTitle}</small>
                </article>)}
              </div>
            </div>
          </div>}
          {(section === "Your plan" || section === "Services") && <div className="presentation-section-layout">
            {heading(section === "Your plan" ? "Your Advantage 360 plan" : "How we support your team")}
            <div className={section === "Services" ? "plan-grid services-grid" : "plan-grid"}>
              {(section === "Services" ? cards : ADVANTAGE_360_PILLARS).map(card =>
                <article className="agreement-presentation-service" key={card.title}>
                  <div className="agreement-presentation-service-heading">
                    {"backTitle" in card && <span>{String(card.backTitle)}</span>}<strong>{card.title}</strong>
                  </div><p>{card.detail}</p>
                </article>)}
            </div>
            <p className="plan-note">{section === "Services" ? "Onsite work and new projects may be billed separately. Your agreement sets the scope of service." : "Your agreement determines which equipment, services and subscriptions are covered."}</p>
          </div>}
          {section === "Recovery" && <div className="presentation-section-layout">
            {heading(recoveryTitle)}
            <div className="agreement-presentation-body">
              <article className="agreement-presentation-service"><span className="presentation-kicker">Backup and disaster recovery</span><p>{recovery}</p></article>
              <aside className="agreement-presentation-summary"><span className="presentation-kicker">Recovery target</span><strong>Under an hour</strong><p>{timing}</p></aside>
            </div>
          </div>}
          {section === "Agreement" && <div className="presentation-section-layout agreement-presentation">
            {heading("Your monthly services")}
            <div className="agreement-presentation-body">
              <div className="agreement-presentation-services" tabIndex={0} aria-label="Monthly services" role="region">
                {lines.map((line,i) => <article className="agreement-presentation-service" key={i}>
                  <div className="agreement-presentation-service-heading"><strong>{line.name}</strong></div>
                  <p>{description(line)}</p>
                  <div className="agreement-presentation-service-meta"><span>Quantity <b>{line.quantity}</b></span>
                    <span>Extended price <b>{dollars(total([line]))}</b></span></div>
                </article>)}
              </div>
              <aside className="agreement-presentation-sidebar">
                <div className="agreement-presentation-summary"><span className="presentation-kicker">Monthly total</span><strong>{amount}</strong></div>
                <div className="agreement-presentation-note"><b>About this summary</b><p>Each amount covers the full quantity shown. The monthly total includes any credits listed here.</p></div>
              </aside>
            </div>
          </div>}
        </div>
      </main>
      <footer className="presentation-footer"><span>{index+1} / {sections.length} <small className="presentation-version">· v{APP_VERSION}</small></span>
        <div><button disabled={!index} onClick={() => go(index-1)}>Previous</button>
          <button className="next" disabled={index === last} onClick={() => go(index+1)}>Next <ArrowIcon /></button></div>
      </footer>
    </div>
  </div>;
}
