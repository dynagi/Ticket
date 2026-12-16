
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import {
  Users,
  ShieldCheck,
  UserRound,
  LogOut,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useAuth, type AuraUser } from "../auth/AuthContext";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

interface DashboardStats {
  totalUsers: number;
  totalAdmins: number;
  totalRegularUsers: number;
}

interface UserResponse {
  success: boolean;
  users: AuraUser[];
  pagination: {
    page: number;
    limit: number;
    totalUsers: number;
    totalPages: number;
  };
}

export default function AdminDashboard() {
  const { user, token, loading, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<AuraUser[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token || user?.role !== "ADMIN") return;

    const fetchDashboard = async () => {
      setFetching(true);
      setError("");

      try {
        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const [statsResponse, usersResponse] = await Promise.all([
          fetch(`${API_URL}/api/admin/stats`, { headers }),
          fetch(`${API_URL}/api/admin/users?page=${page}&limit=10`, {
            headers,
          }),
        ]);

        if (
          statsResponse.status === 401 ||
          statsResponse.status === 403 ||
          usersResponse.status === 401 ||
          usersResponse.status === 403
        ) {
          throw new Error("Your session is invalid or expired. Please log in again.");
        }

        if (!statsResponse.ok || !usersResponse.ok) {
          throw new Error("Unable to load admin dashboard data.");
        }

        const statsData = await statsResponse.json();
        const usersData: UserResponse = await usersResponse.json();

        setStats(statsData.stats);
        setUsers(usersData.users);
        setTotalPages(Math.max(1, usersData.pagination.totalPages));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setFetching(false);
      }
    };

    fetchDashboard();
  }, [token, user, page]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.email.toLowerCase().includes(term)
    );
  }, [users, search]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#100e0b] text-[#d7b56d]">
        Checking your session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="min-h-screen bg-[#100e0b] text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-5 md:px-10">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-[0.15em] text-[#e2c17e]">
            AURA
          </h1>
          <p className="mt-1 text-xs text-white/45">
            Administration Panel
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-sm font-semibold">{user.name}</p>
            <p className="text-xs text-[#d7b56d]">Administrator</p>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm transition hover:border-[#d7b56d] hover:text-[#e2c17e]"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 md:px-10">
        <div className="mb-8">
          <p className="text-sm uppercase tracking-[0.2em] text-[#d7b56d]">
            Overview
          </p>
          <h2 className="mt-2 text-3xl font-bold">Dashboard</h2>
          <p className="mt-2 text-sm text-white/45">
            Monitor AURA users and platform activity.
          </p>
        </div>

        <div className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            title="Total Users"
            value={stats?.totalUsers}
            icon={<Users size={22} />}
          />
          <StatCard
            title="Regular Users"
            value={stats?.totalRegularUsers}
            icon={<UserRound size={22} />}
          />
          <StatCard
            title="Administrators"
            value={stats?.totalAdmins}
            icon={<ShieldCheck size={22} />}
          />
        </div>

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#1b1813]">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-lg font-semibold">Registered Users</h3>
              <p className="mt-1 text-xs text-white/45">
                Manage and view AURA accounts.
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
              />
              <input
                type="search"
                placeholder="Search this page..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#d7b56d]"
              />
            </div>
          </div>

          {error && (
            <div className="m-5 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300">
              {error}
              <button
                onClick={() => setPage((current) => current)}
                className="ml-3 underline"
              >
                Retry
              </button>
            </div>
          )}

          {fetching ? (
            <div className="p-12 text-center text-sm text-white/50">
              <RefreshCw className="mx-auto mb-3 animate-spin" />
              Loading dashboard data...
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-white/45">
                    <tr>
                      <th className="px-5 py-4">Name</th>
                      <th className="px-5 py-4">Email</th>
                      <th className="px-5 py-4">Role</th>
                      <th className="px-5 py-4">Joined</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.07]">
                    {filteredUsers.map((item) => (
                      <tr key={item.id} className="hover:bg-white/[0.03]">
                        <td className="whitespace-nowrap px-5 py-4 font-medium">
                          {item.name}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-white/60">
                          {item.email}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs ${
                              item.role === "ADMIN"
                                ? "bg-[#d7b56d]/15 text-[#e2c17e]"
                                : "bg-white/10 text-white/65"
                            }`}
                          >
                            {item.role}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-white/50">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}

                    {filteredUsers.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-5 py-12 text-center text-white/45"
                        >
                          No users found on this page.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4">
                <p className="text-xs text-white/45">
                  Page {page} of {totalPages}
                </p>

                <div className="flex gap-2">
                  <button
                    disabled={page <= 1 || fetching}
                    onClick={() => setPage((current) => current - 1)}
                    className="rounded-lg border border-white/15 p-2 disabled:opacity-30"
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <button
                    disabled={page >= totalPages || fetching}
                    onClick={() => setPage((current) => current + 1)}
                    className="rounded-lg border border-white/15 p-2 disabled:opacity-30"
                    aria-label="Next page"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number | undefined;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#1b1813] p-6">
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm text-white/50">{title}</p>
        <span className="text-[#d7b56d]">{icon}</span>
      </div>
      <p className="text-3xl font-bold">
        {value === undefined ? "—" : value}
      </p>
    </div>
  );
}
