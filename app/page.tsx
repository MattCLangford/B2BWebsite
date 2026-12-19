"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ChevronDown, LayoutGrid, Mail, X } from "lucide-react";
import ReviewForm from "./review-form";

const apps = [
  ["outlook", "Outlook"], ["teams", "Teams"], ["excel", "Excel"],
  ["sharepoint", "SharePoint"], ["power-automate", "Power Automate"], ["copilot", "Copilot"],
];

const examples = [
  {
    icon: "outlook", title: "Follow up on new enquiries",
    text: "When an enquiry lands in Outlook, add it to your sales system, assign an owner in Teams and draft a reply for them to check.",
  },
  {
    icon: "sharepoint", title: "Route invoices for approval",
    text: "Save invoices to SharePoint, use AI to extract the supplier and amount, then send them to the right person for approval.",
  },
  {
    icon: "excel", title: "Prepare a weekly sales update",
    text: "Bring order data into Excel, flag changes since last week and draft a summary for your team to review before sharing it.",
  },
];

const steps = [
  ["Describe one task", "Tell us what slows your team down, which tools you use and how often you repeat the work."],
  ["We investigate", "We look at how your systems could connect, which steps could run automatically and where a person should stay involved."],
  ["Get a reply by email", "We share a suggested starting point and any questions that still need answering. You can decide if a call would be helpful."],
];

const questions = [
  ["Do we need to use Microsoft 365?", "Our focus is on small and medium-sized businesses that use Microsoft 365 alongside other software. It’s fine if just one step of your process happens in a Microsoft app."],
  ["Can you connect our existing software?", "Tell us which CRM, accounting package or other tools you use. We’ll look at the connections they support and flag any gaps or extra licences before suggesting a solution."],
  ["Do we need AI for every task?", "No. A fixed rule can often handle tasks such as routing an approval. AI can help when a task involves reading documents, classifying messages or drafting a response for someone to check."],
  ["Will you need access to our systems?", "No access is needed for the initial review. A general description is enough. Please leave out passwords, customer details and confidential information."],
];

const titles = {
  process: "How it works",
  examples: "Examples of automation",
  questions: "Frequently asked questions",
  review: "Request a workflow review",
};
type Panel = keyof typeof titles;

export default function Home() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [sent, setSent] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  function show(next: Panel) {
    setPanel(next);
    if (!modal.current?.open) modal.current?.showModal();
    closeButton.current?.focus({ preventScroll: true });
    if (modal.current) modal.current.scrollTop = 0;
  }

  function close() {
    modal.current?.close();
  }

  function review() {
    show("review");
  }

  return (
    <>
      <div className="page">
        <header className="wrap header">
          <img className="mark" src="/favicon.svg" width="52" height="43" alt="" />
          <nav aria-label="Main">
            <button type="button" className="nav-link" onClick={() => show("process")} aria-haspopup="dialog">How it works</button>
            <button type="button" className="nav-link" onClick={() => show("questions")} aria-haspopup="dialog">FAQs</button>
            <button type="button" className="button contact" onClick={review} aria-haspopup="dialog">
              <Mail aria-hidden="true" size={18} /> Get in touch
            </button>
          </nav>
        </header>

        <main className="wrap hero">
          <div className="copy">
            <div className="eyebrow">
              <span className="ms" aria-hidden="true"><i /><i /><i /><i /></span>
              Microsoft 365 automation &amp; AI
            </div>
            <h1>Connected systems.<br /><span>Less busywork.</span></h1>
            <p className="intro">
              We help small and medium-sized businesses connect their apps and use AI to cut time spent on data entry, reporting and follow-ups.
            </p>
            <div className="actions">
              <button type="button" className="button primary" onClick={review} aria-haspopup="dialog">Request a review</button>
              <button type="button" className="button secondary" onClick={() => show("examples")} aria-haspopup="dialog">
                <LayoutGrid aria-hidden="true" size={18} /> See examples
              </button>
            </div>
            <p className="reassurance">
              <CheckCircle2 size={17} aria-hidden="true" />
              We’ll review your workflow by email. No call needed.
            </p>
          </div>
          <div className="art">
            <img src="/integrations.webp" width="1402" height="1122" fetchPriority="high"
              alt="Microsoft 365 connected to Outlook, Teams, Excel and SharePoint" />
          </div>
        </main>

        <footer className="wrap integrations">
          <h2>Tools we work with</h2>
          <ul>
            {apps.map(([icon, name]) => (
              <li key={icon}>
                <img src={`/apps/${icon}.svg`} width="40" height="40" alt="" />
                {name}
              </li>
            ))}
          </ul>
        </footer>
      </div>

      <dialog ref={modal} aria-labelledby="panel-title" onClose={() => {
        setPanel(null);
        setSent(false);
      }} onClick={(event) => {
        if (event.currentTarget === event.target) close();
      }}>
        <div className="panel">
          <button ref={closeButton} type="button" className="close" onClick={close} aria-label="Close">
            <X size={21} aria-hidden="true" />
          </button>
          <h2 id="panel-title">{sent && panel === "review" ? "Request received" : panel && titles[panel]}</h2>
          {panel === "process" && (
            <ol className="info-list">
              {steps.map(([title, text], i) => (
                <li key={title}>
                  <span className="step">{i + 1}</span>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ol>
          )}
          {panel === "examples" && (
            <ul className="info-list">
              {examples.map(({ icon, title, text }) => (
                <li key={icon}>
                  <img src={`/apps/${icon}.svg`} width="36" height="36" alt="" />
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ul>
          )}
          {panel === "questions" && (
            <div className="questions">
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}<ChevronDown size={18} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          )}
          {panel === "review" ? (
            <ReviewForm sent={sent} onSent={() => {
              if (modal.current?.open) {
                setSent(true);
                modal.current.scrollTop = 0;
              }
            }} close={close} />
          ) : (
            <button type="button" className="button primary panel-action" onClick={review}>Request a review</button>
          )}
        </div>
      </dialog>
    </>
  );
}
