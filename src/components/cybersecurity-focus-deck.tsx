"use client";

import { useEffect, useRef, useState } from "react";
import { focusSlides } from "@/lib/cybersecurity-focus/content";
import type { CybersecurityFocus, FocusPoint } from "@/lib/cybersecurity-focus/content";
import { investment, quoteLineAmount } from "@/lib/cybersecurity-focus/pdf";
import { billingLabels, hasCommercialTerms } from "@/lib/cybersecurity-focus/quote";
import type { ReviewedQuote } from "@/lib/cybersecurity-focus/quote";
import { A360ServiceIcon } from "./a360-service-icon";
import { DeviceCards, TopicExplorer } from "./a360-cybersecurity-presentation";
import deckStyles from "./a360-cybersecurity-presentation.module.css";
import styles from "./cybersecurity-focus.module.css";

function StepList({ points }: { points: FocusPoint[] }) {
  return <ol className={styles.steps}>{points.map(point => <li key={point.title}>
    <span className={deckStyles.icon}><A360ServiceIcon service={point.icon} /></span>
    <div><h2>{point.title}</h2><p>{point.detail}</p></div>
  </li>)}</ol>;
}

function QuoteSlide({ quote }: { quote: ReviewedQuote }) {
  if (!quote.reviewed || !hasCommercialTerms(quote)) return null;
  const amounts = investment(quote);
  return <div className={styles.clientQuote}>
    {quote.reference && <p className={styles.reference}>Proposal {quote.reference}</p>}
    {amounts.length > 0 && <div className={styles.investment}>{amounts.map(item =>
      <div key={item.label}><span>{item.label}</span><strong>{item.amount}</strong></div>)}</div>}
    {quote.lines.length > 0 && <div className={styles.tableScroll}><table>
      <thead><tr><th scope="col">Service or equipment</th><th scope="col">Billing</th><th scope="col">Qty</th><th scope="col">Quoted amount</th></tr></thead>
      <tbody>{quote.lines.map((line, index) => <tr key={index}>
        <th scope="row">{line.title}{line.detail && <small>{line.detail}</small>}</th>
        <td>{billingLabels[line.billing]}</td><td>{line.quantity || "—"}</td><td>{quoteLineAmount(line) || "—"}</td>
      </tr>)}</tbody>
    </table></div>}
  </div>;
}

export function CybersecurityFocusDeck({ company, contact, data, onClose }: {
  company: string; contact: string; data: CybersecurityFocus; onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const slides = focusSlides(data, company);
  const slide = slides[index];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [index]);

  function navigate(next: number) {
    setIndex(Math.max(0, Math.min(slides.length - 1, next)));
    stage.current?.scrollTo({ top: 0 });
  }

  return <dialog ref={dialog} className={`${deckStyles.deck} ${styles.overlay}`} aria-label="Cybersecurity Focus presentation"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        navigate(index + (event.key === "ArrowRight" ? 1 : -1));
      }
    }}>
    <header className={deckStyles.top}>
      <div className={deckStyles.brand}><img src="/advantage-mark.png" alt="" /><img src="/advantage-wordmark-no-a.png" alt="Advantage Technologies" /></div>
      <nav className={deckStyles.nav} aria-label="Presentation sections">{slides.map((item, position) =>
        <button key={item.key} type="button" aria-current={index === position ? "step" : undefined} onClick={() => navigate(position)}>{item.tab}</button>)}</nav>
      <button className={deckStyles.close} type="button" onClick={onClose}>Close</button>
    </header>
    <article ref={stage} className={deckStyles.stage} data-slide={slide.key === "intro" ? "overview" : slide.key === "protection" ? "devices" : slide.key === "landscape" ? "training" : slide.key === "quote" ? "proposal" : slide.key}>
      <div className={deckStyles.slide} key={slide.key}>
        <div className={deckStyles.lead}>
          <p className={deckStyles.eyebrow}>{slide.key === "intro" ? "Advantage 360 · Cybersecurity Focus" : slide.tab}</p>
          <h1 ref={heading} tabIndex={-1}>{slide.title}</h1>
          {slide.key === "intro" && contact && <p className={styles.recipient}>Prepared for {contact}</p>}
          <p className={deckStyles.intro}>{slide.intro}</p>
        </div>
        {slide.key === "protection" && <DeviceCards points={slide.points} />}
        {slide.key === "email" && <TopicExplorer kind="email" points={slide.points} labels={["Account access", "Message safety", "Access review"]} />}
        {slide.key === "network" && <TopicExplorer kind="network" points={slide.points} />}
        {slide.key === "quote" && <QuoteSlide quote={data.quote} />}
        {["intro", "landscape", "support", "onboarding"].includes(slide.key) && slide.points.length > 0 && <StepList points={slide.points} />}
        {slide.question && <p className={deckStyles.question}>{slide.question}</p>}
      </div>
    </article>
    <footer className={deckStyles.footer}>
      <span>Slide {index + 1} of {slides.length}</span>
      <div>
        <button type="button" disabled={!index} onClick={() => navigate(index - 1)}>Back</button>
        <button type="button" disabled={index === slides.length - 1} onClick={() => navigate(index + 1)}>Next →</button>
      </div>
    </footer>
  </dialog>;
}
