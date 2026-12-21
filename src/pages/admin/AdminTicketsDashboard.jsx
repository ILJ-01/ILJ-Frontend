import { useState } from "react";
import { LayoutDashboard, BookOpen, Film, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import PMTickets from "@/components/pm/PMTickets";
import PodTicketsPanel from "@/components/tickets/PodTicketsPanel";
import CommonCreateTicketModal from "@/components/CommonCreateTicketModal";
import BlogKnowledgeHub from "@/pages/dashboard/BlogKnowledgeHub";
import DigitalJinshasanHub from "@/pages/dashboard/DigitalJinshasanHub";

/**
 * Common Tickets Dashboard (replaces the separate Blog & Knowledge and Digital Jinshasan tabs).
 * - Overview: tickets raised across all Pods with Created / Assigned / Pending / Completed status.
 * - Pod workspaces: the full Blog & Knowledge and Digital Jinshasan ticket workflows.
 */
const VIEWS = [
    { id: "overview", label: "All Pods Overview", icon: LayoutDashboard },
    { id: "blog-knowledge", label: "Blog & Knowledge", icon: BookOpen },
    { id: "digital-jinshasan", label: "Digital Jinshasan", icon: Film },
    { id: "people-management", label: "People Management", icon: Users },
];

export default function AdminTicketsDashboard({ initialView = "overview" }) {
    const { user } = useAuth();
    const [view, setView] = useState(initialView);
    const [createOpen, setCreateOpen] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold text-gray-900 font-serif">Tickets Dashboard</h2>
                <p className="text-sm text-gray-500 mt-1">
                    Tickets raised across all Pods in one place. Open a Pod workspace to manage its full workflow.
                </p>
            </div>

            <div className="flex flex-wrap gap-1 bg-white border border-gray-200 p-1.5 rounded-xl w-fit">
                {VIEWS.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => setView(id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${view === id ? "bg-[#ae2b2b] text-white shadow-sm" : "text-gray-600 hover:bg-gray-100"}`}
                    >
                        <Icon className="h-4 w-4" /> {label}
                    </button>
                ))}
            </div>

            {view === "overview" && (
                <PodTicketsPanel
                    title="All Pods — Ticket Summary"
                    onCreateTicket={() => setCreateOpen(true)}
                    refreshKey={refreshKey}
                />
            )}
            {view === "blog-knowledge" && <BlogKnowledgeHub adminMode />}
            {view === "digital-jinshasan" && <DigitalJinshasanHub adminMode />}
            {view === "people-management" && <PMTickets user={user} onChanged={() => setRefreshKey((k) => k + 1)} />}

            <CommonCreateTicketModal
                open={createOpen}
                onOpenChange={setCreateOpen}
                isAdminContext
                onCreated={() => setRefreshKey((k) => k + 1)}
            />
        </div>
    );
}
