
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

type Business = {
  display_name?: string;
  name?: string;
  tagline?: string;
  description?: string;
  category?: string;
  city?: string;
  service_area?: string;
  phone?: string;
  cover_image_url?: string;
};

type Service = {
  id: number;
  name?: string;
  title?: string;
  description?: string;
  price?: number;
  duration_minutes?: number;
};

export default function BusinessDetailPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadBusiness() {
      try {
        const [businessRes, servicesRes] = await Promise.all([
          fetch(`http://localhost:8000/api/public/${slug}`),
          fetch(`http://localhost:8000/api/public/${slug}/services`),
        ]);

        if (!businessRes.ok) throw new Error("Business not found");

        const businessData = await businessRes.json();
        const servicesData = servicesRes.ok
          ? await servicesRes.json()
          : [];

        setBusiness(businessData);
        setServices(Array.isArray(servicesData) ? servicesData : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        setLoading(false);
      }
    }

    if (slug) loadBusiness();
  }, [slug]);

  if (loading) {
    return <main className="min-h-screen p-10">Loading business...</main>;
  }

  if (error || !business) {
    return <main className="min-h-screen p-10">{error || "Business not found"}</main>;
  }

  const businessName =
    business.display_name || business.name || "Local Business";

  return (
    <main className="min-h-screen bg-[#f7f5fa] text-[#19172d]">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <Link href="/" className="text-purple-700 font-semibold">
          ← Back to marketplace
        </Link>

        <section className="mt-8 overflow-hidden rounded-3xl bg-white shadow-lg">
          {business.cover_image_url ? (
            <img
              src={business.cover_image_url}
              alt={businessName}
              className="h-64 w-full object-cover"
            />
          ) : (
            <div className="flex h-64 items-center justify-center bg-[#e9e1f1] text-7xl font-bold text-purple-500">
              {businessName.charAt(0)}
            </div>
          )}

          <div className="p-8">
            <p className="font-bold uppercase tracking-wider text-purple-600">
              {business.category || "Services"}
            </p>
            <h1 className="mt-2 text-4xl font-bold">{businessName}</h1>
            <p className="mt-3 text-lg text-gray-600">
              {business.tagline}
            </p>
            <p className="mt-5 text-gray-700">
              {business.description}
            </p>
            <p className="mt-5 font-semibold text-gray-700">
              📍 {business.city} · {business.service_area}
            </p>
            {business.phone && (
              <p className="mt-2 text-gray-600">☎ {business.phone}</p>
            )}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-3xl font-bold">Our Services</h2>
          <p className="mt-2 text-gray-600">
            Choose a service and book your appointment.
          </p>

          {services.length === 0 ? (
            <div className="mt-6 rounded-2xl bg-white p-8 text-gray-600">
              No services available yet. Please check back soon.
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <article
                  key={service.id}
                  className="rounded-2xl bg-white p-6 shadow-md"
                >
                  <h3 className="text-xl font-bold">
                    {service.name || service.title || "Service"}
                  </h3>
                  <p className="mt-3 text-gray-600">
                    {service.description || "Professional service"}
                  </p>
                  {service.price !== undefined && (
                    <p className="mt-4 text-xl font-bold">
                      €{service.price}
                    </p>
                  )}
                  {service.duration_minutes && (
                    <p className="mt-1 text-sm text-gray-500">
                      {service.duration_minutes} minutes
                    </p>
                  )}
                  <Link
                    href={`/book/${slug}`}
                    className="mt-6 block rounded-xl bg-purple-700 px-5 py-3 text-center font-semibold text-white hover:bg-purple-800"
                  >
                    Book Now →
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

