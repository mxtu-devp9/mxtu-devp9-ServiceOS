
"use client";

import { useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type BookingInfo = {
  business: string;
  booking: string;
  token: string;
};

export default function MyBookingsPage() {
  const [booking, setBooking] = useState<BookingInfo | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    setBooking({
      business: params.get("business") || "",
      booking: params.get("booking") || "",
      token: params.get("token") || "",
    });
  }, []);

  async function manageBooking(action: "cancel" | "reschedule") {
    if (!booking) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/public/${encodeURIComponent(
          booking.business
        )}/bookings/${encodeURIComponent(
          booking.booking
        )}/manage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: booking.token,
            action,
            ...(action === "reschedule" ? { date, time } : {}),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Something went wrong");
      }

      setMessage(
        action === "cancel"
          ? "Your booking has been cancelled."
          : `Your new booking time is ${result.date} at ${result.time}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update booking"
      );
    } finally {
      setLoading(false);
    }
  }

  if (!booking) {
    return <main className="min-h-screen grid place-items-center">Loading...</main>;
  }

  if (!booking.business || !booking.booking || !booking.token) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <p>Invalid or incomplete booking management link.</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-5">
      <section className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-900 p-6 sm:p-8 shadow-xl">
        <h1 className="text-2xl font-bold">Manage your booking</h1>
        <p className="mt-2 text-sm text-slate-400">
          View your booking options and update your appointment.
        </p>

        <div className="mt-6 rounded-xl bg-slate-800 p-4 text-sm">
          <p className="text-slate-400">Business</p>
          <p className="font-semibold">{booking.business}</p>
          <p className="mt-3 text-slate-400">Booking reference</p>
          <p className="font-semibold">#{booking.booking}</p>
        </div>

        <div className="mt-6 space-y-3">
          <h2 className="font-semibold">Reschedule booking</h2>

          <label className="block text-sm text-slate-300">
            New date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-2 w-full rounded-lg bg-slate-800 border border-white/10 p-3 text-white"
            />
          </label>

          <label className="block text-sm text-slate-300">
            New time
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="mt-2 w-full rounded-lg bg-slate-800 border border-white/10 p-3 text-white"
            />
          </label>

          <button
            disabled={loading || !date || !time}
            onClick={() => manageBooking("reschedule")}
            className="w-full rounded-lg bg-violet-600 p-3 font-semibold disabled:opacity-50"
          >
            {loading ? "Please wait..." : "Reschedule booking"}
          </button>

          <div className="border-t border-white/10 my-5" />

          <h2 className="font-semibold">Cancel booking</h2>
          <p className="text-sm text-slate-400">
            This will change your booking status to Cancelled.
          </p>

          <button
            disabled={loading}
            onClick={() => {
              if (window.confirm("Are you sure you want to cancel this booking?")) {
                manageBooking("cancel");
              }
            }}
            className="w-full rounded-lg border border-red-500/40 text-red-400 p-3 font-semibold disabled:opacity-50"
          >
            Cancel booking
          </button>
        </div>

        {message && (
          <p className="mt-5 rounded-lg bg-green-500/10 p-3 text-green-400">
            {message}
          </p>
        )}

        {error && (
          <p className="mt-5 rounded-lg bg-red-500/10 p-3 text-red-400">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
