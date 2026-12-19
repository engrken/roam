"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

type FormState = {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  providerType: string;
  vehicleCategory: string;
  consent: boolean;
  companyWebsite: string;
};

const initialForm: FormState = {
  fullName: "",
  email: "",
  phone: "",
  city: "",
  providerType: "INDIVIDUAL",
  vehicleCategory: "",
  consent: false,
  companyWebsite: "",
};

const vehicleOptions = [
  ["MOTORCYCLE", "Motorcycle"],
  ["SCOOTER", "Scooter"],
  ["CAR", "Car"],
  ["SUV", "SUV / Crossover"],
  ["VAN", "Van / MPV"],
  ["PICKUP", "Pickup"],
  ["BUS", "Bus"],
  ["TRUCK", "Truck"],
  ["OTHER", "Other vehicle"],
];

export default function MarketplaceInterestForm() {
  const [values, setValues] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess(false);

    try {
      const response = await fetch("/api/public/marketplace-leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "HOST",
          fullName: values.fullName,
          email: values.email,
          phone: values.phone,
          city: values.city,
          providerType: values.providerType,
          vehicleCategory: values.vehicleCategory,
          consent: values.consent,
          companyWebsite: values.companyWebsite,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "We couldn't save your Host interest. Please try again.");
      }
      setSuccess(true);
      setValues(initialForm);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We couldn't save your Host interest. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="marketplace-form-success" role="status" aria-live="polite">
        <span className="marketplace-success-mark">✓</span>
        <h2>Your Host interest has been recorded.</h2>
        <p>Thank you. We’ve saved your details and may contact you about Host onboarding and review requirements.</p>
        <Link href="/marketplace">Return to ROAM Marketplace <span aria-hidden="true">→</span></Link>
      </div>
    );
  }

  return (
    <form className="marketplace-interest-form" onSubmit={submit}>
      <div className="marketplace-form-grid">
        <label className="marketplace-field">
          <span>Full name</span>
          <input autoComplete="name" required minLength={2} maxLength={100} value={values.fullName} onChange={event => update("fullName", event.target.value)} placeholder="Your name"/>
        </label>
        <label className="marketplace-field">
          <span>Email address</span>
          <input type="email" autoComplete="email" required maxLength={254} value={values.email} onChange={event => update("email", event.target.value)} placeholder="you@example.com"/>
        </label>
        <label className="marketplace-field">
          <span>City or area</span>
          <input autoComplete="address-level2" required minLength={2} maxLength={100} value={values.city} onChange={event => update("city", event.target.value)} placeholder="e.g. Cebu City"/>
        </label>
        <label className="marketplace-field">
          <span>Phone number <small>Optional</small></span>
          <input type="tel" autoComplete="tel" maxLength={30} value={values.phone} onChange={event => update("phone", event.target.value)} placeholder="+63"/>
        </label>
        <label className="marketplace-field">
          <span>What best describes you?</span>
          <select required value={values.providerType} onChange={event => update("providerType", event.target.value)}>
            <option value="INDIVIDUAL">Individual vehicle owner</option>
            <option value="BUSINESS">Rental business</option>
          </select>
        </label>
        <label className="marketplace-field">
          <span>Vehicle category you may list <small>Required</small></span>
          <select required value={values.vehicleCategory} onChange={event => update("vehicleCategory", event.target.value)}>
            <option value="">Choose a category</option>
            {vehicleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="marketplace-honeypot" aria-hidden="true">
        <label>Leave this field empty<input tabIndex={-1} autoComplete="off" value={values.companyWebsite} onChange={event => update("companyWebsite", event.target.value)}/></label>
      </div>
      <label className="marketplace-consent">
        <input type="checkbox" required checked={values.consent} onChange={event => update("consent", event.target.checked)}/>
        <span>I agree ROAM may contact me about Host onboarding and this request. I have read the <Link href="/privacy" target="_blank">Privacy Policy</Link>.</span>
      </label>
      {error && <p className="marketplace-form-error" role="alert">{error}</p>}
      <button className="marketplace-submit" type="submit" disabled={submitting}>
        {submitting ? "Submitting…" : "Register my Host interest"}<span aria-hidden="true">→</span>
      </button>
      <p className="marketplace-form-note">This is an expression of interest only. It does not approve a Host or vehicle listing, create a reservation, or collect payment.</p>
    </form>
  );
}
