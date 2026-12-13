"use client";

import { useState } from "react";
import { ApiProblem, messageOf, post } from "@/lib/web/api";

const TOPICS: [string, string][] = [["rollout", "School rollout"], ["pricing", "Pricing"], ["privacy", "Data and privacy"], ["help", "Help"], ["other", "Something else"]];

export function ContactForm({ topic }: { topic?: string }) {
  const [v, setV] = useState({ name: "", email: "", school: "", topic: TOPICS.some(([k]) => k === topic) ? topic! : "rollout", message: "", website: "" });
  const [error, setError] = useState<unknown>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");

  const set = (key: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [key]: e.target.value });
  const wrong = (key: string) => (error instanceof ApiProblem ? error.problem.errors?.find((e) => e.path === `/${key}`)?.message : undefined);
  const hint = (key: string) => wrong(key) && <span className="field-error" id={`c-${key}-e`}>{wrong(key)}</span>;
  const marks = (key: string) => ({ "aria-invalid": wrong(key) ? true : undefined, "aria-describedby": wrong(key) ? `c-${key}-e` : undefined });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await post("/v1/public/contact", v);
      setState("sent");
    } catch (err) {
      setError(err);
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="tile3" role="status">
        <h2 style={{ margin: 0 }}>Message received</h2>
        <p>Thank you, {v.name}. We will reply to {v.email}.</p>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void send(e)} noValidate aria-label="Contact us">
      {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
      <label>Your name<input autoComplete="name" required maxLength={120} value={v.name} onChange={set("name")} {...marks("name")} />{hint("name")}</label>
      <label>Email address<input type="email" autoComplete="email" required maxLength={254} value={v.email} onChange={set("email")} {...marks("email")} />{hint("email")}</label>
      <label>School or organisation (optional)<input autoComplete="organization" maxLength={200} value={v.school} onChange={set("school")} {...marks("school")} />{hint("school")}</label>
      <label>Topic<select value={v.topic} onChange={set("topic")} {...marks("topic")}>{TOPICS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>{hint("topic")}</label>
      <label>Message<textarea required minLength={10} maxLength={4000} value={v.message} onChange={set("message")} {...marks("message")} />{hint("message")}</label>
      <span className="trap" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={v.website} onChange={set("website")} /></label></span>
      <button type="submit" className="btn2 solid" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
