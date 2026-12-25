
"use client";

import BusinessProfileSettings from "./BusinessProfileSettings";
import AuthScreen from "./AuthScreen";
import { useEffect, useMemo, useState } from "react";

import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardList,
  BriefcaseBusiness,
  Receipt,
  CreditCard,
  ChartNoAxesCombined,
  Bell,
  Settings,
  Plus,
  Pencil,
  Trash2,
  LogOut,
  X,
  ArrowUpRight,
  Wrench,
} from "lucide-react";

import { api, getToken, SessionUser } from "@/lib/api";

type Kind =
  | "customers"
  | "appointments"
  | "jobs"
  | "employees"
  | "invoices"
  | "payments"
  | "services"
  | "notifications";

type RecordItem = {
  id: number;
  [key: string]: unknown;
};

const nav = [
  ["Overview", "overview", LayoutDashboard],
  ["Customers", "customers", Users],
  ["Appointments", "appointments", CalendarDays],
  ["Jobs & Tasks", "jobs", ClipboardList],
  ["Employees", "employees", BriefcaseBusiness],
  ["Services", "services", Wrench],
  ["Invoices", "invoices", Receipt],
  ["Payments", "payments", CreditCard],
  ["Reports", "reports", ChartNoAxesCombined],
  ["Notifications", "notifications", Bell],
  ["Settings", "settings", Settings],
] as const;

const configs: Record<
  Kind,
  {
    title: string;
    subtitle: string;
    fields: {
      key: string;
      label: string;
      placeholder: string;
      options?: string[];
    }[];
  }
> = {
  customers: {
    title: "Customers",
    subtitle: "Manage your customer relationships and service history.",
    fields: [
      { key: "name", label: "Customer name", placeholder: "Full name" },
      { key: "email", label: "Email", placeholder: "name@example.com" },
      { key: "phone", label: "Phone", placeholder: "+49 ..." },
      { key: "location", label: "Location", placeholder: "Berlin, Germany" },
    ],
  },

  appointments: {
    title: "Appointments",
    subtitle: "Plan schedules, assign employees and manage services.",
    fields: [
      { key: "title", label: "Appointment", placeholder: "Service name" },
      { key: "customer", label: "Customer", placeholder: "Customer name" },
      { key: "date", label: "Date", placeholder: "2026-11-20" },
      { key: "time", label: "Time", placeholder: "09:00" },
      { key: "status", label: "Status", placeholder: "Scheduled" },
    ],
  },

  jobs: {
    title: "Jobs & Tasks",
    subtitle: "Organize service work, assign employees and track progress.",
    fields: [
      { key: "title", label: "Job title", placeholder: "Service task" },
      { key: "customer", label: "Customer", placeholder: "Customer name" },
      { key: "employee", label: "Assigned employee", placeholder: "Employee name" },
      { key: "duedate", label: "Due date", placeholder: "2026-11-20" },
      { key: "status", label: "Status", placeholder: "Pending" },
      { key: "priority", label: "Priority", placeholder: "Medium" },
    ],
  },

  employees: {
    title: "Employees",
    subtitle: "Manage your team and responsibilities.",
    fields: [
      { key: "name", label: "Employee name", placeholder: "Full name" },
      { key: "email", label: "Email", placeholder: "name@business.com" },
      { key: "phone", label: "Phone", placeholder: "+49 ..." },
      { key: "role", label: "Role", placeholder: "Technician" },
      {
        key: "working_days",
        label: "Working days",
        placeholder: "Monday, Tuesday, Wednesday, Thursday, Friday",
      },
      { key: "start_time", label: "Start time", placeholder: "09:00" },
      { key: "end_time", label: "End time", placeholder: "17:00" },
    ],
  },

  services: {
    title: "Services",
    subtitle: "Create and manage the services customers can book.",
    fields: [
      { key: "name", label: "Service name", placeholder: "Home Cleaning" },
      { key: "description", label: "Description", placeholder: "Describe your service" },
      { key: "category", label: "Category", placeholder: "Cleaning" },
      { key: "price", label: "Price (€)", placeholder: "75" },
      { key: "duration", label: "Duration (minutes)", placeholder: "60" },
    ],
  },

  invoices: {
    title: "Invoices",
    subtitle: "Create and track customer invoices.",
    fields: [
      { key: "invoicenumber", label: "Invoice number", placeholder: "INV-0001" },
      { key: "customer", label: "Customer", placeholder: "Customer name" },
      { key: "amount", label: "Amount (€)", placeholder: "0.00" },
      { key: "invoice_date", label: "Invoice date", placeholder: "Auto-generated" },
      { key: "duedate", label: "Due date", placeholder: "2026-11-30" },
      { key: "status", label: "Status", placeholder: "Draft" },
    ],
  },

  payments: {
    title: "Payments",
    subtitle: "Monitor incoming and outstanding payments.",
    fields: [
      { key: "reference", label: "Reference", placeholder: "Payment reference" },
      { key: "customer", label: "Customer", placeholder: "Customer name" },
      { key: "amount", label: "Amount (€)", placeholder: "0.00" },
      { key: "payment_date", label: "Payment date", placeholder: "Auto-generated" },
      {
        key: "method",
        label: "Method",
        placeholder: "Select payment method",
        options: ["Cash", "Bank transfer", "Online"],
      },
      {
        key: "status",
        label: "Status",
        placeholder: "Select payment status",
        options: ["Pending", "Completed", "Failed", "Refunded"],
      },
    ],
  },

  notifications: {
    title: "Notifications",
    subtitle: "View and manage your business notifications.",
    fields: [
      {
        key: "title",
        label: "Notification title",
        placeholder: "New booking received",
      },
      {
        key: "message",
        label: "Message",
        placeholder: "A customer has booked a service.",
      },
      {
        key: "type",
        label: "Notification type",
        placeholder: "Select notification type",
        options: ["Booking", "Appointment", "Payment", "System"],
      },
      {
        key: "status",
        label: "Status",
        placeholder: "Select status",
        options: ["Unread", "Read"],
      },
    ],
  },
};

const statusColors: Record<string, { bg: string; text: string }> = {
  requested: { bg: "#3B3020", text: "#F5C66A" },
  confirmed: { bg: "#173D32", text: "#79DDB0" },
  scheduled: { bg: "#24375A", text: "#91B9FF" },
  completed: { bg: "#263D2B", text: "#A5E6A5" },
  cancelled: { bg: "#48252B", text: "#FF9CA5" },
};

const appointmentStatuses = [
  "Requested",
  "Confirmed",
  "Scheduled",
  "Completed",
  "Cancelled",
];

export default function ServiceOSApp() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [tokenReady, setTokenReady] = useState(false);
  const [section, setSection] = useState("overview");

  const [records, setRecords] = useState<RecordItem[]>([]);
  const [dashboardAppointments, setDashboardAppointments] = useState<RecordItem[]>([]);

  const [reportData, setReportData] = useState({
    customers: [] as RecordItem[],
    payments: [] as RecordItem[],
  });

  const [allCounts, setAllCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [dateRange, setDateRange] = useState("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = getToken();

    if (token) {
      api<SessionUser>("/api/auth/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("serviceos_token"))
        .finally(() => setTokenReady(true));
    } else {
      setTokenReady(true);
    }
  }, []);

  const kind = section as Kind;
  const isResource = Object.keys(configs).includes(section);

  async function loadResource(target = section) {
    if (!Object.keys(configs).includes(target)) return;

    try {
      const data = await api<RecordItem[]>(`/api/${target}`);
      setRecords(data);

      setAllCounts((prev) => ({
        ...prev,
        [target]: data.length,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load records");
    }
  }

  async function loadCounts() {
    const entries = await Promise.all(
      Object.keys(configs).map(async (key) => {
        try {
          const data = await api<RecordItem[]>(`/api/${key}`);
          return [key, data.length] as const;
        } catch {
          return [key, 0] as const;
        }
      })
    );

    setAllCounts(Object.fromEntries(entries));
  }

  useEffect(() => {
    if (user) {
      loadCounts();
      if (isResource) loadResource();
    }
  }, [user, section]);

  useEffect(() => {
    if (!user) return;

    let active = true;

    api<RecordItem[]>("/api/appointments")
      .then((data) => {
        if (active) setDashboardAppointments(data);
      })
      .catch((e) => {
        console.error("Unable to load dashboard appointments:", e);
      });

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user || section !== "reports") return;

    let active = true;

    Promise.all([
      api<RecordItem[]>("/api/customers"),
      api<RecordItem[]>("/api/payments"),
    ])
      .then(([customers, payments]) => {
        if (active) {
          setReportData({ customers, payments });
        }
      })
      .catch((e) => {
        console.error("Unable to load reports:", e);
      });

    return () => {
      active = false;
    };
  }, [user, section]);

  const filtered = useMemo(() => {
    return records.filter((row) => {
      const matchesSearch = JSON.stringify(row)
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesStatus =
        kind !== "appointments" ||
        statusFilter === "all" ||
        String(row.status ?? "").toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter, kind]);

  function openCreate() {
    setEditing(null);
    setForm({});
    setError("");
    setModal(true);
  }

  function openEdit(row: RecordItem) {
    setEditing(row);

    const values: Record<string, string> = {};

    (configs[kind]?.fields || []).forEach((field) => {
      values[field.key] = String(row[field.key] ?? "");
    });

    setForm(values);
    setError("");
    setModal(true);
  }

  async function saveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const path = `/api/${kind}${editing ? `/${editing.id}` : ""}`;

      const result = await api<RecordItem>(path, {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify({ data: form }),
      });

      setRecords((current) =>
        editing
          ? current.map((row) => (row.id === editing.id ? result : row))
          : [result, ...current]
      );

      setAllCounts((prev) => ({
        ...prev,
        [kind]: (prev[kind] || 0) + (editing ? 0 : 1),
      }));

      setModal(false);

      if (kind === "appointments") {
        const updated = await api<RecordItem[]>("/api/appointments");
        setDashboardAppointments(updated);
      }

      if (kind === "customers" || kind === "payments") {
        const [customers, payments] = await Promise.all([
          api<RecordItem[]>("/api/customers"),
          api<RecordItem[]>("/api/payments"),
        ]);
        setReportData({ customers, payments });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteRecord(id: number) {
    if (!window.confirm("Delete this record permanently?")) return;

    try {
      await api(`/api/${kind}/${id}`, {
        method: "DELETE",
      });

      setRecords((current) => current.filter((row) => row.id !== id));

      setAllCounts((prev) => ({
        ...prev,
        [kind]: Math.max(0, (prev[kind] || 1) - 1),
      }));

      if (kind === "appointments") {
        const updated = await api<RecordItem[]>("/api/appointments");
        setDashboardAppointments(updated);
      }

      if (kind === "customers" || kind === "payments") {
        const [customers, payments] = await Promise.all([
          api<RecordItem[]>("/api/customers"),
          api<RecordItem[]>("/api/payments"),
        ]);
        setReportData({ customers, payments });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function updateAppointmentStatus(
    row: RecordItem,
    newStatus: string
  ) {
    setError("");

    try {
      const updated = await api<RecordItem>(
        `/api/appointments/${row.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            data: {
              ...row,
              status: newStatus,
            },
          }),
        }
      );

      setRecords((current) =>
        current.map((item) => (item.id === row.id ? updated : item))
      );

      const dashboardUpdated = await api<RecordItem[]>("/api/appointments");
      setDashboardAppointments(dashboardUpdated);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update appointment status"
      );
    }
  }

  function logout() {
    localStorage.removeItem("serviceos_token");
    setUser(null);
    setRecords([]);
    setDashboardAppointments([]);
    setReportData({ customers: [], payments: [] });
    setSection("overview");
  }

  if (!tokenReady) {
    return <div className="auth-screen">Loading ServiceOS...</div>;
  }

  if (!user) {
    return (
      <AuthScreen
        onSuccess={(token, currentUser) => {
          localStorage.setItem("serviceos_token", token);
          setUser(currentUser);
        }}
      />
    );
  }

  const title = nav.find((item) => item[1] === section)?.[0] || "Overview";

  const totalRecords = Object.values(allCounts).reduce(
    (a, b) => a + b,
    0
  );

  const unreadNotifications = records.filter(
    (row) =>
      section === "notifications" &&
      String(row.status ?? "").toLowerCase() === "unread"
  ).length;

  // Booking Performance calculations.
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dashboardStatus = (row: RecordItem) =>
    String(row.status ?? "").trim().toLowerCase();

  const upcomingBookings = dashboardAppointments.filter((row) => {
    const status = dashboardStatus(row);
    const bookingDate = new Date(`${String(row.date ?? "")}T00:00:00`);

    return (
      !Number.isNaN(bookingDate.getTime()) &&
      bookingDate >= today &&
      !["cancelled", "completed", "no-show", "refunded"].includes(status)
    );
  }).length;

  const completedBookings = dashboardAppointments.filter(
    (row) => dashboardStatus(row) === "completed"
  ).length;

  const cancelledBookings = dashboardAppointments.filter(
    (row) => dashboardStatus(row) === "cancelled"
  ).length;

  const recentBookings = [...dashboardAppointments]
    .sort((a, b) => {
      const dateA = `${String(a.date ?? "")} ${String(a.time ?? "")}`;
      const dateB = `${String(b.date ?? "")} ${String(b.time ?? "")}`;
      return dateB.localeCompare(dateA);
    })
    .slice(0, 5);

  // Reports calculations.
  const completedPayments = reportData.payments.filter(
    (payment) =>
      String(payment.status ?? "").toLowerCase() === "completed"
  );

  const todayString = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
  }).format(new Date());

  const todayDate = new Date(`${todayString}T00:00:00`);

  const paymentDate = (payment: RecordItem) =>
    String(payment.payment_date ?? "").slice(0, 10);

  const rangeStart = () => {
    const start = new Date(todayDate);

    if (dateRange === "week") {
      const day = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - day);
    } else if (dateRange === "month") {
      start.setDate(1);
    } else if (dateRange === "30days") {
      start.setDate(start.getDate() - 29);
    }

    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
    }).format(start);
  };

  const filteredPayments = completedPayments.filter((payment) => {
    const date = paymentDate(payment);

    if (!date) return false;

    if (dateRange === "custom") {
      if (customStart && date < customStart) return false;
      if (customEnd && date > customEnd) return false;
      return true;
    }

    if (dateRange === "all") return true;

    return date >= rangeStart() && date <= todayString;
  });

  const totalRevenue = filteredPayments.reduce(
    (sum, payment) => sum + (Number(payment.amount) || 0),
    0
  );

  const pendingPayments = reportData.payments.filter(
    (payment) =>
      String(payment.status ?? "").toLowerCase() === "pending"
  ).length;

  const failedPayments = reportData.payments.filter(
    (payment) =>
      String(payment.status ?? "").toLowerCase() === "failed"
  ).length;

  const monthlyRevenue = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth() - (5 - index),
      1
    );

    const monthKey = `${monthDate.getFullYear()}-${String(
      monthDate.getMonth() + 1
    ).padStart(2, "0")}`;

    const value = filteredPayments
      .filter((payment) => paymentDate(payment).startsWith(monthKey))
      .reduce(
        (sum, payment) => sum + (Number(payment.amount) || 0),
        0
      );

    return {
      label: monthDate.toLocaleDateString("en", { month: "short" }),
      value,
    };
  });

  const maxMonthlyRevenue = Math.max(
    ...monthlyRevenue.map((month) => month.value),
    1
  );

  function exportReportsCSV() {
    const rows = [
      ["Reference", "Customer", "Amount", "Method", "Status", "Payment Date"],
      ...filteredPayments.map((payment) => [
        payment.reference ?? "",
        payment.customer ?? "",
        payment.amount ?? "",
        payment.method ?? "",
        payment.status ?? "",
        payment.payment_date ?? "",
      ]),
    ];

    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "serviceos-revenue-report.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  const bookingStats = [
    { label: "Completed", value: completedBookings },
    { label: "Upcoming", value: upcomingBookings },
    { label: "Cancelled", value: cancelledBookings },
  ];

  const maxBookingValue = Math.max(
    ...bookingStats.map((item) => item.value),
    1
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <div className="brand-name">serviceos</div>
            <div className="brand-sub">BUSINESS SUITE</div>
          </div>
        </div>

        <div className="workspace-chip">
          <strong>{user.organization_name}</strong>
          <small>Business workspace</small>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav className="nav-list">
          {nav.map(([label, id, Icon]) => (
            <button
              key={id}
              className={`nav-link ${section === id ? "active" : ""}`}
              onClick={() => {
                setSection(id);
                setSearch("");
                setStatusFilter("all");
                setError("");
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          Signed in as
          <br />
          <strong>{user.name}</strong>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <strong>/ {title}</strong>
          </div>

          <div className="topbar-user">
            <span>{user.name}</span>

            <button
              className="icon-button"
              title="Sign out"
              onClick={logout}
            >
              <LogOut size={17} />
            </button>

            <div className="avatar">
              {user.name
                .split(" ")
                .map((x) => x[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
          </div>
        </header>

        <main className="page-content">
          {section === "overview" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">BUSINESS OVERVIEW</div>
                  <h1>Welcome, {user.name.split(" ")[0]}</h1>
                  <p>Here's what's happening with your business.</p>
                </div>

                <button
                  className="primary-button"
                  onClick={() => setSection("appointments")}
                >
                  <Plus size={17} /> New appointment
                </button>
              </div>

              <div className="stats-grid">
                {[
                  ["Customers", allCounts.customers || 0, Users],
                  ["Appointments", allCounts.appointments || 0, CalendarDays],
                  ["Scheduled jobs", allCounts.jobs || 0, ClipboardList],
                  ["Invoices", allCounts.invoices || 0, Receipt],
                ].map(([label, value, Icon]: any) => (
                  <article className="stat-card" key={label}>
                    <div className="stat-icon">
                      <Icon size={19} />
                    </div>
                    <span className="stat-label">{label}</span>
                    <strong>{value}</strong>
                    <small>Current workspace records</small>
                  </article>
                ))}
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Workspace activity</h2>
                    <p>Your business records at a glance.</p>
                  </div>
                  <span className="pill">{totalRecords} total records</span>
                </div>

                <div className="stats-grid" style={{ margin: 0 }}>
                  {nav
                    .filter((x) => Object.keys(configs).includes(x[1]))
                    .map(([label, id, Icon]) => (
                      <button
                        key={id}
                        className="nav-link"
                        style={{ background: "#222139" }}
                        onClick={() => setSection(id)}
                      >
                        <Icon size={18} />
                        <span>
                          {label} · {allCounts[id] || 0}
                        </span>
                        <ArrowUpRight size={15} />
                      </button>
                    ))}
                </div>

                {totalRecords === 0 && (
                  <p
                    style={{
                      color: "#B9AEC9",
                      fontSize: 12,
                      marginTop: 22,
                    }}
                  >
                    Your workspace is empty. Start by adding your first
                    customer or appointment.
                  </p>
                )}
              </section>

              <section className="panel" style={{ marginTop: 24 }}>
                <div className="panel-heading">
                  <div>
                    <h2>Booking Performance</h2>
                    <p>Track your appointment activity and booking status.</p>
                  </div>

                  <button
                    className="secondary-button"
                    onClick={() => setSection("appointments")}
                  >
                    View appointments <ArrowUpRight size={15} />
                  </button>
                </div>

                <div className="stats-grid" style={{ margin: 0 }}>
                  {[
                    {
                      label: "Total bookings",
                      value: dashboardAppointments.length,
                      color: "#91B9FF",
                    },
                    {
                      label: "Upcoming",
                      value: upcomingBookings,
                      color: "#79DDB0",
                    },
                    {
                      label: "Completed",
                      value: completedBookings,
                      color: "#A5E6A5",
                    },
                    {
                      label: "Cancelled",
                      value: cancelledBookings,
                      color: "#FF9CA5",
                    },
                  ].map((item) => (
                    <article className="stat-card" key={item.label}>
                      <span className="stat-label">{item.label}</span>
                      <strong style={{ color: item.color }}>
                        {item.value}
                      </strong>
                      <small>Booking records</small>
                    </article>
                  ))}
                </div>

                <div style={{ marginTop: 28 }}>
                  <div className="panel-heading">
                    <div>
                      <h2>Recent bookings</h2>
                      <p>Your latest five appointments.</p>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>CUSTOMER</th>
                          <th>SERVICE</th>
                          <th>DATE</th>
                          <th>TIME</th>
                          <th>STATUS</th>
                        </tr>
                      </thead>

                      <tbody>
                        {recentBookings.map((row) => {
                          const status = dashboardStatus(row);
                          const colors = statusColors[status];

                          return (
                            <tr key={row.id}>
                              <td>{String(row.customer ?? "—")}</td>
                              <td>{String(row.title ?? "—")}</td>
                              <td>{String(row.date ?? "—")}</td>
                              <td>{String(row.time ?? "—")}</td>
                              <td>
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "6px 12px",
                                    borderRadius: "20px",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    background: colors?.bg || "#353147",
                                    color: colors?.text || "#D8C8E8",
                                  }}
                                >
                                  {String(row.status ?? "Unknown")}
                                </span>
                              </td>
                            </tr>
                          );
                        })}

                        {recentBookings.length === 0 && (
                          <tr>
                            <td className="empty-state" colSpan={5}>
                              No bookings available yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </>
          )}

          {section === "reports" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">BUSINESS ANALYTICS</div>
                  <h1>Reports & Analytics</h1>
                  <p>Monitor your business performance and revenue.</p>
                </div>
              </div>

              <section className="panel" style={{ marginBottom: 24 }}>
                <div className="panel-heading">
                  <div>
                    <h2>Report date range</h2>
                    <p>Filter completed payments by payment date.</p>
                  </div>

                  <button
                    className="primary-button"
                    onClick={exportReportsCSV}
                  >
                    Export CSV
                  </button>
                </div>

                <div className="toolbar">
                  <select
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                  >
                    <option value="all">All time</option>
                    <option value="week">This week</option>
                    <option value="month">This month</option>
                    <option value="30days">Last 30 days</option>
                    <option value="custom">Custom range</option>
                  </select>

                  {dateRange === "custom" && (
                    <>
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                      />
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                      />
                    </>
                  )}
                </div>
              </section>

              <div className="stats-grid">
                <article className="stat-card">
                  <span className="stat-label">Total Revenue</span>
                  <strong>€{totalRevenue.toFixed(2)}</strong>
                  <small>Completed payments only</small>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Total Bookings</span>
                  <strong>{dashboardAppointments.length}</strong>
                  <small>All appointment records</small>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Total Customers</span>
                  <strong>{reportData.customers.length}</strong>
                  <small>Registered customers</small>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Completed Payments</span>
                  <strong>{filteredPayments.length}</strong>
                  <small>Successfully completed in selected range</small>
                </article>
              </div>

              <section className="panel" style={{ marginTop: 24 }}>
                <div className="panel-heading">
                  <div>
                    <h2>Booking Performance</h2>
                    <p>Appointment status breakdown.</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 22 }}>
                  {bookingStats.map((item) => (
                    <div key={item.label}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: 8,
                        }}
                      >
                        <strong>{item.label}</strong>
                        <span>{item.value}</span>
                      </div>

                      <div
                        style={{
                          height: 12,
                          background: "#302D42",
                          borderRadius: 20,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${(item.value / maxBookingValue) * 100}%`,
                            background: "#CBB3E8",
                            borderRadius: 20,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel" style={{ marginTop: 24 }}>
                <div className="panel-heading">
                  <div>
                    <h2>Monthly Revenue</h2>
                    <p>Revenue from completed payments over the last six months.</p>
                  </div>
                  <strong>€{totalRevenue.toFixed(2)}</strong>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
                    alignItems: "end",
                    gap: 14,
                    minHeight: 220,
                    paddingTop: 20,
                  }}
                >
                  {monthlyRevenue.map((month) => (
                    <div
                      key={month.label}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "end",
                        gap: 10,
                        height: 210,
                      }}
                    >
                      <strong style={{ fontSize: 11 }}>
                        €{month.value.toFixed(0)}
                      </strong>

                      <div
                        style={{
                          height: 140,
                          width: "100%",
                          display: "flex",
                          alignItems: "end",
                          background: "#302D42",
                          borderRadius: 9,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            height: `${(month.value / maxMonthlyRevenue) * 100}%`,
                            minHeight: month.value > 0 ? 5 : 0,
                            background: "#CBB3E8",
                            borderRadius: 9,
                          }}
                        />
                      </div>

                      <span style={{ fontSize: 12 }}>{month.label}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel" style={{ marginTop: 24 }}>
                <div className="panel-heading">
                  <div>
                    <h2>Payment Overview</h2>
                    <p>Current payment status breakdown.</p>
                  </div>
                </div>

                <div className="stats-grid">
                  <article className="stat-card">
                    <span className="stat-label">Completed</span>
                    <strong>{filteredPayments.length}</strong>
                  </article>

                  <article className="stat-card">
                    <span className="stat-label">Pending</span>
                    <strong>{pendingPayments}</strong>
                  </article>

                  <article className="stat-card">
                    <span className="stat-label">Failed</span>
                    <strong>{failedPayments}</strong>
                  </article>
                </div>
              </section>
            </>
          )}

          {isResource && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">WORKSPACE MANAGEMENT</div>
                  <h1>{configs[kind].title}</h1>
                  <p>{configs[kind].subtitle}</p>
                </div>

                <button className="primary-button" onClick={openCreate}>
                  <Plus size={17} /> Add{" "}
                  {kind === "jobs" ? "job" : kind.slice(0, -1)}
                </button>
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>{configs[kind].title} directory</h2>
                    <p>Manage your workspace records.</p>
                  </div>

                  <span className="pill">{records.length} records</span>
                </div>

                <div className="toolbar">
                  <input
                    placeholder={`Search ${kind}...`}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />

                  {kind === "appointments" && (
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="all">All statuses</option>
                      {appointmentStatuses.map((status) => (
                        <option key={status} value={status.toLowerCase()}>
                          {status}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {error && <div className="error-text">{error}</div>}

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {configs[kind].fields.map((field) => (
                          <th key={field.key}>{field.label.toUpperCase()}</th>
                        ))}
                        <th>ACTIONS</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filtered.map((row) => (
                        <tr key={row.id}>
                          {configs[kind].fields.map((field) => {
                            const value = String(row[field.key] ?? "—");
                            const status = value.toLowerCase();

                            return (
                              <td key={field.key}>
                                {kind === "appointments" &&
                                field.key === "status" ? (
                                  <span
                                    style={{
                                      display: "inline-block",
                                      padding: "6px 12px",
                                      borderRadius: "20px",
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      background:
                                        statusColors[status]?.bg || "#353147",
                                      color:
                                        statusColors[status]?.text || "#D8C8E8",
                                    }}
                                  >
                                    {value}
                                  </span>
                                ) : (
                                  value
                                )}
                              </td>
                            );
                          })}

                          <td>
                            <div className="row-actions">
                              {kind === "appointments" && (
                                <>
                                  <button
                                    className="secondary-button"
                                    onClick={() =>
                                      updateAppointmentStatus(row, "Confirmed")
                                    }
                                    disabled={
                                      String(row.status).toLowerCase() ===
                                      "confirmed"
                                    }
                                  >
                                    Confirm
                                  </button>

                                  <button
                                    className="secondary-button"
                                    onClick={() =>
                                      updateAppointmentStatus(row, "Completed")
                                    }
                                    disabled={
                                      String(row.status).toLowerCase() ===
                                      "completed"
                                    }
                                  >
                                    Complete
                                  </button>

                                  <button
                                    className="secondary-button"
                                    onClick={() =>
                                      updateAppointmentStatus(row, "Cancelled")
                                    }
                                    disabled={
                                      String(row.status).toLowerCase() ===
                                      "cancelled"
                                    }
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}

                              <button
                                className="icon-button"
                                onClick={() => openEdit(row)}
                                title="Edit"
                              >
                                <Pencil size={14} />
                              </button>

                              <button
                                className="icon-button"
                                onClick={() => deleteRecord(row.id)}
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {filtered.length === 0 && (
                        <tr>
                          <td
                            className="empty-state"
                            colSpan={configs[kind].fields.length + 1}
                          >
                            No records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {section === "settings" && <BusinessProfileSettings />}
        </main>
      </div>

      {modal && isResource && (
        <div
          className="modal-backdrop"
          onClick={() => setModal(false)}
        >
          <section
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-heading">
              <div>
                <h2>
                  {editing ? "Edit" : "Add"}{" "}
                  {configs[kind].title.slice(0, -1)}
                </h2>
                <p>Changes are saved to your workspace.</p>
              </div>

              <button
                className="icon-button"
                onClick={() => setModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form className="modal-form" onSubmit={saveRecord}>
              {configs[kind].fields
                .filter(
                  (field) =>
                    !["payment_date", "invoice_date"].includes(field.key)
                )
                .map((field) => (
                  <label key={field.key}>
                    {field.label}

                    {field.options ? (
                      <select
                        required
                        value={form[field.key] || ""}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                      >
                        <option value="" disabled>
                          {field.placeholder}
                        </option>

                        {field.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : kind === "appointments" && field.key === "status" ? (
                      <select
                        value={form[field.key] || "Requested"}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                      >
                        {appointmentStatuses.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        required={["name", "title"].includes(field.key)}
                        value={form[field.key] || ""}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                      />
                    )}
                  </label>
                ))}

              {error && <div className="error-text">{error}</div>}

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setModal(false)}
                >
                  Cancel
                </button>

                <button className="primary-button" disabled={busy}>
                  {busy ? "Saving..." : "Save record"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
