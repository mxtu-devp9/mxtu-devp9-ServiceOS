
"use client";

import { useEffect, useState } from "react";

const API = "http://localhost:8000";

type Booking = {
  booking_id: number;
  customer: string;
  service: string;
  employee: string;
  date: string;
  time: string;
  duration_minutes: number;
  price: number;
  status: string;
};

type SavedBooking = {
  slug: string;
  booking_id: number;
  manage_token: string;
};

export default function MyBookingsPage() {
  const [slug, setSlug] = useState("acme-services");
  const [bookingId, setBookingId] = useState("");
  const [token, setToken] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Automatically restore the booking details saved by the booking page.
  useEffect(() => {
    const saved = sessionStorage.getItem(
      "serviceos_booking_management"
    );

    if (!saved) return;

    try {
      const details: SavedBooking = JSON.parse(saved);

      setSlug(details.slug || "acme-services");
      setBookingId(String(details.booking_id || ""));
      setToken(details.manage_token || "");
    } catch {
      sessionStorage.removeItem("serviceos_booking_management");
    }
  }, []);

  async function manage(action: "view" | "reschedule" | "cancel") {
    if (!slug.trim() || !bookingId.trim() || !token.trim()) {
      setError("Please enter your business slug, booking ID and token.");
      return;
    }

    if (action === "reschedule" && (!date || !time)) {
      setError("Please select a new date and time.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API}/api/public/${encodeURIComponent(slug)}/bookings/${encodeURIComponent(bookingId)}/manage`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            manage_token: token,
            action,
            ...(action === "reschedule" ? { date, time } : {}),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Something went wrong. Please try again."
        );
      }

      if (action === "view") {
        setBooking(result);
        setMessage("Booking details loaded successfully.");
      }

      if (action === "cancel") {
        setBooking((current) =>
          current ? { ...current, status: "Cancelled" } : current
        );
        setMessage("Your booking has been cancelled.");
      }

      if (action === "reschedule") {
        setMessage("Your booking has been rescheduled.");

        // Refresh the booking details after a successful reschedule.
        const refreshed = await fetch(
          `${API}/api/public/${encodeURIComponent(slug)}/bookings/${encodeURIComponent(bookingId)}/manage`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              manage_token: token,
              action: "view",
            }),
          }
        );

        const refreshedResult = await refreshed.json();

        if (!refreshed.ok) {
          throw new Error(
            refreshedResult.detail || "Could not refresh booking details."
          );
        }

        setBooking(refreshedResult);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process your request."
      );
    } finally {
      setLoading(false);
    }
  }

  const isFinalStatus = ["cancelled", "completed", "no-show"].includes(
    (booking?.status || "").toLowerCase()
  );

  return (
    <main className="min-h-screen bg-[#101014] px-4 py-12 text-white">
      <div className="mx-auto max-w-2xl">
        <a
          href="/"
          className="text-sm text-gray-400 hover:text-white"
        >
          ← Back to ServiceOS
        </a>

        <h1 className="mt-8 text-3xl font-bold">
          My Bookings
        </h1>

        <p className="mt-2 text-gray-400">
          View, reschedule or cancel your appointment.
        </p>

        <section className="mt-8 space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Business slug
            </label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="acme-services"
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Booking ID
            </label>
            <input
              type="number"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              placeholder="Enter booking ID"
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Private management token
            </label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Your private booking token"
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 outline-none focus:border-violet-400"
            />
          </div>

          <button
            onClick={() => manage("view")}
            disabled={loading || !slug || !bookingId || !token}
            className="w-full rounded-lg bg-violet-500 p-3 font-semibold text-white hover:bg-violet-600 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Find my booking"}
          </button>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="text-sm text-green-400">
              {message}
            </p>
          )}
        </section>

        {booking && (
          <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">
                Booking #{booking.booking_id}
              </h2>

              <span className="rounded-full bg-violet-500/20 px-3 py-1 text-sm text-violet-300">
                {booking.status}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-400">Customer</p>
                <p className="mt-1">{booking.customer}</p>
              </div>

              <div>
                <p className="text-gray-400">Service</p>
                <p className="mt-1">{booking.service}</p>
              </div>

              <div>
                <p className="text-gray-400">Employee</p>
                <p className="mt-1">{booking.employee}</p>
              </div>

              <div>
                <p className="text-gray-400">Date and time</p>
                <p className="mt-1">
                  {booking.date} · {booking.time}
                </p>
              </div>

              <div>
                <p className="text-gray-400">Duration</p>
                <p className="mt-1">
                  {booking.duration_minutes} minutes
                </p>
              </div>

              <div>
                <p className="text-gray-400">Price</p>
                <p className="mt-1">
                  €{Number(booking.price).toFixed(2)}
                </p>
              </div>
            </div>

            {!isFinalStatus && (
              <>
                <div className="mt-7 border-t border-white/10 pt-5">
                  <h3 className="font-semibold">
                    Reschedule appointment
                  </h3>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="min-w-0 rounded-lg border border-white/10 bg-black/30 p-3 text-white"
                    />

                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="min-w-0 rounded-lg border border-white/10 bg-black/30 p-3 text-white"
                    />
                  </div>

                  <button
                    onClick={() => manage("reschedule")}
                    disabled={loading || !date || !time}
                    className="mt-3 w-full rounded-lg border border-violet-400 p-3 text-violet-300 hover:bg-violet-500/10 disabled:opacity-50"
                  >
                    {loading ? "Please wait..." : "Reschedule booking"}
                  </button>
                </div>

                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        "Are you sure you want to cancel this booking?"
                      )
                    ) {
                      void manage("cancel");
                    }
                  }}
                  disabled={loading}
                  className="mt-4 w-full rounded-lg border border-red-500/40 p-3 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                >
                  Cancel booking
                </button>
              </>
            )}

            {isFinalStatus && (
              <p className="mt-6 border-t border-white/10 pt-4 text-sm text-gray-400">
                This booking is {booking.status.toLowerCase()} and can no longer be changed.
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
