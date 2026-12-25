
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

type Business = {
  name: string;
  slug: string;
};

type Service = {
  id: number;
  name: string;
  description: string;
  duration_minutes: number;
  price: number;
};

type BookingResult = {
  message: string;
  booking_id: number;
  status: string;
  service: string;
  employee_id: number;
  employee: string;
  price: number;
  duration_minutes: number;
  manage_token: string;
};

type AvailabilityResult = {
  date: string;
  slots: string[];
};

export default function PublicBookingPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;

  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slots, setSlots] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    email: "",
    service_id: "",
    date: "",
    time: "",
    notes: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const [businessResult, serviceResult] = await Promise.all([
          api<Business>(`/api/public/${slug}`),
          api<Service[]>(`/api/public/${slug}/services`),
        ]);

        if (!cancelled) {
          setBusiness(businessResult);
          setServices(serviceResult);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load booking page."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (slug) void load();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const selectedService = services.find(
    (item) => String(item.id) === form.service_id
  );

  useEffect(() => {
    let cancelled = false;

    async function loadSlots() {
      if (!slug || !form.date || !form.service_id) {
        setSlots([]);
        return;
      }

      setSlotsLoading(true);
      setSlots([]);

      try {
        const query = new URLSearchParams({
          date: form.date,
          service_id: form.service_id,
        });

        const result = await api<AvailabilityResult>(
          `/api/public/${slug}/availability?${query.toString()}`
        );

        if (!cancelled) {
          setSlots(result.slots || []);

          if (form.time && !(result.slots || []).includes(form.time)) {
            setForm((current) => ({ ...current, time: "" }));
          }
        }
      } catch {
        if (!cancelled) {
          setSlots([]);
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    }

    void loadSlots();

    return () => {
      cancelled = true;
    };
  }, [slug, form.date, form.service_id]);

  const today = new Date();
  const minDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  function update<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedService) {
      setError("Please select an active service.");
      return;
    }

    if (!form.time || !slots.includes(form.time)) {
      setError("Please select an available time slot.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await api<BookingResult>(
        `/api/public/${slug}/bookings`,
        {
          method: "POST",
          body: JSON.stringify({
            customer_name: form.customer_name.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || null,
            service_id: Number(form.service_id),
            date: form.date,
            time: form.time,
            notes: form.notes.trim(),
          }),
        }
      );

      if (!result.manage_token) {
        throw new Error(
          "Booking was created, but the management token was not returned. Please contact the business with your booking ID."
        );
      }

      // Keep the private token in this browser session only.
      sessionStorage.setItem(
        "serviceos_booking_management",
        JSON.stringify({
          slug,
          booking_id: result.booking_id,
          manage_token: result.manage_token,
        })
      );

      setSuccess(
        `Booking #${result.booking_id} submitted successfully. ${result.service} · Assigned employee: ${result.employee} · €${Number(result.price).toFixed(2)} · ${result.duration_minutes} minutes.`
      );

      setForm({
        customer_name: "",
        phone: "",
        email: "",
        service_id: "",
        date: "",
        time: "",
        notes: "",
      });

      setSlots([]);

      // Open My Bookings after showing the confirmation.
      window.setTimeout(() => {
        router.push("/my-bookings");
      }, 1800);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Booking failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#353147] bg-[#11111F] px-4 py-3 text-sm text-[#F5F0FC] outline-none focus:border-[#CBB3E8] placeholder:text-[#81758F]";

  const labelClass =
    "mb-2 block text-sm font-medium text-[#F5F0FC]";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#11111F] p-6 text-[#F5F0FC]">
        Loading booking page...
      </main>
    );
  }

  if (!business) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#11111F] p-6 text-[#F5F0FC]">
        <div className="max-w-md rounded-2xl border border-[#353147] bg-[#1C1B2D] p-8 text-center">
          <h1 className="text-xl font-semibold">
            Booking page unavailable
          </h1>
          <p className="mt-3 text-sm text-[#B9AEC9]">
            {error || "Business not found."}
          </p>
          <button
            className="mt-5 text-sm text-[#CBB3E8] underline"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#11111F] px-4 py-8 text-[#F5F0FC] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-xl">
        <header className="mb-8 text-center">
          <div className="mb-5 inline-flex rounded-xl bg-[#CBB3E8]/15 px-4 py-2 text-sm font-semibold text-[#CBB3E8]">
            ServiceOS Booking
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Book an appointment
          </h1>

          <p className="mt-3 text-[#B9AEC9]">
            Request your appointment with{" "}
            <strong className="text-[#F5F0FC]">
              {business.name}
            </strong>
          </p>
        </header>

        <section className="rounded-2xl border border-[#353147] bg-[#1C1B2D] p-5 shadow-2xl sm:p-8">
          {success && (
            <div
              role="status"
              className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300"
            >
              {success}
              <p className="mt-2 text-xs text-green-200">
                Opening your booking details...
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          {services.length === 0 && (
            <p className="mb-5 rounded-xl border border-[#353147] bg-[#11111F] p-4 text-sm text-[#B9AEC9]">
              No active services are available for online booking yet.
            </p>
          )}

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className={labelClass} htmlFor="customer_name">
                Full name *
              </label>
              <input
                id="customer_name"
                className={inputClass}
                required
                minLength={2}
                maxLength={160}
                autoComplete="name"
                placeholder="Your full name"
                value={form.customer_name}
                onChange={(e) =>
                  update("customer_name", e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="phone">
                Phone number *
              </label>
              <input
                id="phone"
                className={inputClass}
                type="tel"
                required
                minLength={5}
                maxLength={40}
                autoComplete="tel"
                placeholder="+49 ..."
                value={form.phone}
                onChange={(e) => update("phone", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                className={inputClass}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="service_id">
                Select service *
              </label>

              <select
                id="service_id"
                className={inputClass}
                required
                value={form.service_id}
                onChange={(e) => {
                  update("service_id", e.target.value);
                  update("time", "");
                }}
              >
                <option value="">Choose a service</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} — €{service.price.toFixed(2)}
                  </option>
                ))}
              </select>

              {selectedService && (
                <div className="mt-3 rounded-xl border border-[#353147] bg-[#11111F] p-4">
                  <p className="font-semibold">
                    {selectedService.name}
                  </p>

                  {selectedService.description && (
                    <p className="mt-1 text-sm text-[#B9AEC9]">
                      {selectedService.description}
                    </p>
                  )}

                  <div className="mt-3 flex justify-between text-sm">
                    <span className="text-[#B9AEC9]">
                      {selectedService.duration_minutes} minutes
                    </span>
                    <strong className="text-[#D4FF3F]">
                      €{selectedService.price.toFixed(2)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="date">
                Preferred date *
              </label>

              <input
                id="date"
                className={inputClass}
                type="date"
                min={minDate}
                required
                value={form.date}
                onChange={(e) => {
                  update("date", e.target.value);
                  update("time", "");
                }}
              />
            </div>

            <div>
              <p className={labelClass}>
                Available time slots *
              </p>

              {!form.service_id || !form.date ? (
                <p className="rounded-xl border border-[#353147] bg-[#11111F] p-4 text-sm text-[#B9AEC9]">
                  Select a service and date to see available times.
                </p>
              ) : slotsLoading ? (
                <p className="rounded-xl border border-[#353147] bg-[#11111F] p-4 text-sm text-[#B9AEC9]">
                  Checking available times...
                </p>
              ) : slots.length === 0 ? (
                <p className="rounded-xl border border-[#353147] bg-[#11111F] p-4 text-sm text-[#B9AEC9]">
                  No available slots for this date. Please choose another date.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={form.time === slot}
                      onClick={() => update("time", slot)}
                      className={`rounded-lg border px-3 py-3 text-sm font-medium transition ${
                        form.time === slot
                          ? "border-[#D4FF3F] bg-[#D4FF3F] text-[#17172D]"
                          : "border-[#353147] bg-[#11111F] text-[#F5F0FC] hover:border-[#CBB3E8]"
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="notes">
                Additional notes
              </label>
              <textarea
                id="notes"
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={1000}
                placeholder="Anything we should know?"
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={
                submitting ||
                services.length === 0 ||
                !form.time ||
                slotsLoading
              }
              className="w-full rounded-xl bg-[#D4FF3F] px-5 py-3.5 font-semibold text-[#17172D] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Request appointment"}
            </button>

            <p className="text-center text-xs leading-5 text-[#B9AEC9]">
              This is an appointment request. The business will confirm your booking.
            </p>
          </form>
        </section>

        <footer className="mt-6 text-center text-xs text-[#81758F]">
          Powered by ServiceOS
        </footer>
      </div>
    </main>
  );
}
