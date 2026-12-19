import { type FormEvent, useRef, useState } from "react";
import { CheckCircle2, LoaderCircle } from "lucide-react";

type Props = { sent: boolean; onSent: () => void; close: () => void };

export default function ReviewForm({ sent, onSent, close }: Props) {
  const id = useRef<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      id.current ??= crypto.randomUUID();
      const result = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, id: id.current }),
        signal: AbortSignal.timeout(20000),
      });
      if (!form.isConnected) return;
      if (result.status === 201 && (await result.json() as { ok?: boolean }).ok) {
        onSent();
      } else if (result.status === 400) {
        setError("Check your email address and fill in each required field.");
      } else if (result.status === 429) {
        setError("We’ve received several requests. Please try again in ten minutes.");
      } else {
        setError("We couldn’t save your request. Please try again in a moment.");
      }
    } catch {
      setError("We couldn’t confirm your request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) return (
    <div className="confirmation" role="status">
      <CheckCircle2 size={44} aria-hidden="true" />
      <p>Thanks for sharing your workflow. We’ll look into the tools you use and email you with our initial thoughts or any follow-up questions.</p>
      <button type="button" className="button primary" onClick={close} autoFocus>Done</button>
    </div>
  );

  return (
    <>
      <p>Describe one task you’d like to simplify. We’ll look into it and reply by email.</p>
      <form onSubmit={submit}>
        <div className="field-row">
          <label>Your name
            <input name="name" autoComplete="name" required maxLength={100} pattern={".*\\S.*"} />
          </label>
          <label>Work email
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
        </div>
        <label>Company name or website
          <input name="business" autoComplete="organization" required maxLength={180} pattern={".*\\S.*"} />
        </label>
        <label>Which tools do you use? <span>(optional)</span>
          <input name="tools" placeholder="Outlook, Excel, Xero…" maxLength={250} />
        </label>
        <label>What do you do manually, and how often?
          <textarea name="workflow" required maxLength={2000} rows={3} placeholder="Every week we copy orders from emails into a spreadsheet…" />
        </label>
        <input type="text" name="fax" hidden autoComplete="off" tabIndex={-1} aria-hidden="true" />
        <p className="privacy">We’ll store your details to review and respond to this enquiry. Please leave out passwords and sensitive information.</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? <><LoaderCircle className="spinner" size={19} aria-hidden="true" /> Sending…</> : "Send request"}
        </button>
      </form>
    </>
  );
}
