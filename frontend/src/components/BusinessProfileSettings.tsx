
"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { api } from "@/lib/api";

type BusinessProfile = {
  display_name: string;
  tagline: string;
  description: string;
  category: string;
  city: string;
  service_area: string;
  phone: string;
  logo_url: string;
  cover_image_url: string;
  is_published: boolean;
};

const emptyProfile: BusinessProfile = {
  display_name: "",
  tagline: "",
  description: "",
  category: "",
  city: "",
  service_area: "",
  phone: "",
  logo_url: "",
  cover_image_url: "",
  is_published: false,
};

const fields = [
  { key: "display_name", label: "Business name", placeholder: "Acme Services", required: true },
  { key: "tagline", label: "Tagline", placeholder: "Your trusted local professionals" },
  { key: "description", label: "Description", placeholder: "Describe your business and services...", multiline: true },
  { key: "category", label: "Category", placeholder: "Cleaning, Plumbing, Beauty...", required: true },
  { key: "city", label: "City", placeholder: "Berlin", required: true },
  { key: "service_area", label: "Service area", placeholder: "Berlin and surrounding areas" },
  { key: "phone", label: "Business phone", placeholder: "+49 ..." },
  { key: "logo_url", label: "Logo image URL", placeholder: "https://example.com/logo.png" },
  { key: "cover_image_url", label: "Cover image URL", placeholder: "https://example.com/cover.jpg" },
] as const;

const inputStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  padding: "13px 15px",
  border: "1px solid #353147",
  borderRadius: "10px",
  background: "#11111F",
  color: "#F5F0FC",
  fontSize: "14px",
  outline: "none",
  boxSizing: "border-box",
};

const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "9px",
  color: "#D8CDE5",
  fontSize: "13px",
  fontWeight: 600,
  minWidth: 0,
};

export default function BusinessProfileSettings() {
  const [profile, setProfile] = useState<BusinessProfile>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api<BusinessProfile | null>("/api/business/profile")
      .then((data) => {
        if (active && data) {
          setProfile({ ...emptyProfile, ...data });
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Could not load profile.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof BusinessProfile>(
    key: K,
    value: BusinessProfile[K]
  ) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await api<{
        message?: string;
        is_published: boolean;
      }>("/api/business/profile", {
        method: "PUT",
        body: JSON.stringify(profile),
      });

      setMessage(
        result.is_published
          ? "Business profile saved and published successfully."
          : "Business profile saved successfully."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="panel" style={{ color: "#F5F0FC" }}>
        Loading business profile...
      </section>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "26px", width: "100%" }}>
      <header>
        <div className="eyebrow">BUSINESS SETTINGS</div>
        <h1 style={{ color: "#F5F0FC", fontSize: "32px", margin: "10px 0" }}>
          Business Profile
        </h1>
        <p style={{ color: "#B9AEC9", fontSize: "14px" }}>
          Manage how customers see your business on ServiceOS.
        </p>
      </header>

      <form
        onSubmit={save}
        style={{
          background: "#1C1B2D",
          border: "1px solid #353147",
          borderRadius: "18px",
          padding: "28px",
          display: "flex",
          flexDirection: "column",
          gap: "26px",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div>
          <h2 style={{ color: "#F5F0FC", fontSize: "19px", fontWeight: 700 }}>
            Public business information
          </h2>
          <p style={{ color: "#B9AEC9", fontSize: "13px", marginTop: "6px" }}>
            Complete these details to create your marketplace profile.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
            gap: "22px",
            width: "100%",
          }}
        >
          {fields.map((field) => {
            const value = profile[field.key];

            return (
              <label
                key={field.key}
                style={{
                  ...labelStyle,
                  gridColumn: "multiline" in field && field.multiline
                    ? "1 / -1"
                    : "auto",
                }}
              >
                <span>
                  {field.label}
                  {"required" in field && field.required ? " *" : ""}
                </span>

                {"multiline" in field && field.multiline ? (
                  <textarea
                    rows={5}
                   required={"required" in field ? Boolean(field.required) : false}
                    maxLength={5000}
                    value={value}
                    onChange={(e) => update(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    style={{
                      ...inputStyle,
                      resize: "vertical",
                      minHeight: "130px",
                      lineHeight: 1.6,
                    }}
                  />
                ) : (
                  <input
                    type={field.key === "phone" ? "tel" : field.key.includes("_url") ? "url" : "text"}
                    required={"required" in field && field.required}
                    value={value}
                    onChange={(e) => update(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    style={inputStyle}
                  />
                )}
              </label>
            );
          })}
        </div>

        <div
          style={{
            padding: "20px",
            border: "1px solid #353147",
            borderRadius: "12px",
            background: "#171627",
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: "14px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={profile.is_published}
              onChange={(e) => update("is_published", e.target.checked)}
              style={{ width: "18px", height: "18px", accentColor: "#CBB3E8" }}
            />
            <span>
              <strong style={{ color: "#F5F0FC", display: "block", fontSize: "15px" }}>
                Publish business profile
              </strong>
              <small style={{ color: "#B9AEC9", display: "block", marginTop: "5px" }}>
                Allow customers to discover your business on ServiceOS.
              </small>
            </span>
          </label>
        </div>

        {error && (
          <p style={{ color: "#FF7777", fontSize: "13px" }}>{error}</p>
        )}

        {message && (
          <p style={{ color: "#A3E6A3", fontSize: "13px" }}>{message}</p>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className="primary-button"
            style={{ minWidth: "190px", opacity: saving ? 0.7 : 1 }}
          >
            {saving ? "Saving..." : "Save business profile"}
          </button>
        </div>
      </form>
    </div>
  );
}
