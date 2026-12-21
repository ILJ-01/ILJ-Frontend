import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { CheckCircle, Clock, Star, MessageSquare, Calendar } from "lucide-react";
import { downloadICS } from "@/lib/ics";
import { JAINIFIC_PROJECT_ID } from "@/lib/podVolunteerFilter";
import MyPMTickets from "@/components/pm/MyPMTickets";

export default function MyTicketsPage() {
    const { user } = useAuth();
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user) fetchTasks();
    }, [user]);

    const fetchTasks = async () => {
        setLoading(true);
        try {
            // Jainific Pod tickets (stored in the legacy `tasks` table)
            const { data: taskData, error: taskError } = await supabase
                .from('tasks')
                .select('*, project:projects(title), event:events(title)')
                .eq('assignee_id', user.id)
                .eq('project_id', JAINIFIC_PROJECT_ID)
                .order('deadline', { ascending: true });

            if (taskError) throw taskError;
            setTasks(taskData || []);
        } catch (err) {
            console.error("Fetch Data Error:", err);
        } finally {
            setLoading(false);
        }
    };

    const updateStatus = async (taskId, newStatus) => {
        try {
            const { error } = await supabase
                .from('tasks')
                .update({ status: newStatus })
                .eq('id', taskId);

            if (error) throw error;

            setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
        } catch (e) {
            console.error("Update Status Error:", e);
            alert("Failed to update status");
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'completed': return 'bg-green-100 text-green-800 border-green-200';
            case 'in_progress': return 'bg-blue-100 text-blue-800 border-blue-200';
            default: return 'bg-[#ae2b2b]/5 text-[#ae2b2b] border-[#ae2b2b]/20';
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold text-gray-900">My Tickets</h2>
                <p className="text-gray-500">Tickets assigned to you. (Blog &amp; Knowledge and Digital Jinshasan tickets are in their Pod workspaces.)</p>
            </div>

            <MyPMTickets userId={user?.id} />

            <h3 className="text-lg font-bold text-gray-900">Jainific Tickets</h3>
            {loading ? (
                <div className="flex justify-center p-12"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#ae2b2b]"></div></div>
            ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    {tasks.length === 0 ? (
                            <div className="text-center py-16">
                                <CheckCircle className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                                <p className="text-gray-500">No Jainific tickets assigned to you yet.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {tasks.map(task => (
                                    <div key={task.id} className="p-6 hover:bg-gray-50 transition-colors flex flex-col md:flex-row gap-4 md:items-center">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className={`px-2 py-0.5 rounded textxs font-medium border ${getStatusColor(task.status)} uppercase text-[10px] tracking-wider`}>
                                                    {task.status.replace('_', ' ')}
                                                </span>
                                                {task.project && <span className="text-xs text-gray-400">• {task.project.title}</span>}
                                                {task.event && <span className="text-xs text-gray-400">• {task.event.title}</span>}
                                            </div>
                                            <h3 className="text-lg font-bold text-gray-900">{task.title}</h3>
                                            <p className="text-gray-600 mt-1 text-sm">{task.description}</p>
                                            {task.deadline && (
                                                <div className="flex items-center gap-4 mt-2">
                                                    <p className={`text-xs font-medium flex items-center gap-1
                                                ${new Date(task.deadline) < new Date() && task.status !== 'completed' ? 'text-red-500' : 'text-gray-500'}
                                            `}>
                                                        <Clock className="h-3 w-3" /> Due: {new Date(task.deadline).toLocaleDateString()}
                                                    </p>
                                                    <button
                                                        onClick={() => {
                                                            const event = {
                                                                title: task.title,
                                                                description: task.description,
                                                                startTime: new Date(task.deadline),
                                                                endTime: new Date(task.deadline),
                                                            };
                                                            downloadICS(event, `jainific_ticket_${task.id}.ics`);
                                                        }}
                                                        className="text-xs text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 transition-colors"
                                                    >
                                                        <Calendar className="h-3 w-3" /> Add to Calendar
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {task.status === 'pending' && (
                                                <button
                                                    onClick={() => updateStatus(task.id, 'in_progress')}
                                                    className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                                                >
                                                    Start
                                                </button>
                                            )}
                                            {task.status === 'in_progress' && (
                                                <button
                                                    onClick={() => updateStatus(task.id, 'completed')}
                                                    className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors"
                                                >
                                                    Mark Done
                                                </button>
                                            )}
                                            {task.status === 'completed' && (
                                                <span className="flex items-center text-green-600 font-medium text-sm">
                                                    <CheckCircle className="h-5 w-5 mr-1" /> Completed
                                                </span>
                                            )}
                                        </div>

                                        {task.status === 'completed' && (task.rating || task.feedback_comments) && (
                                            <div className="mt-4 p-5 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-100 relative shadow-sm">
                                               

                                                {task.rating && (
                                                    <div className="flex flex-col gap-1.5 mb-3 pt-1">
                                                        <div className="flex gap-1">
                                                            {[1, 2, 3, 4, 5].map(s => (
                                                                <Star key={s} className={`h-4.5 w-4.5 transition-all ${s <= task.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`} />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {task.feedback_comments && (
                                                    <div className="flex gap-3">
                                                        <div className="shrink-0 mt-1">
                                                            <MessageSquare className="h-4 w-4 text-gray-400" />
                                                        </div>
                                                        <p className="text-sm text-gray-700 italic leading-relaxed font-serif">
                                                            "{task.feedback_comments}"
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                </div>
            )}
        </div>
    );
}
