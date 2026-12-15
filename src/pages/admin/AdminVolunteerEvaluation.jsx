import { useEffect, useState } from "react";
import VolunteerEvaluationSummary from "@/components/VolunteerEvaluationSummary";
import {
  fetchCrossPodEvaluationData,
  computeVolunteerEvaluationSummaries,
} from "@/lib/volunteerEvaluation";

export default function AdminVolunteerEvaluation() {
  const [summaries, setSummaries] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadEvaluation();
  }, []);

  const loadEvaluation = async () => {
    setLoading(true);
    try {
      const raw = await fetchCrossPodEvaluationData();
      setProjects(raw.projects || []);
      setSummaries(computeVolunteerEvaluationSummaries(raw));
    } catch (err) {
      console.error("Failed to load volunteer evaluations:", err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-sm text-gray-500">
        Aggregating cross-pod volunteer contributions and star ratings...
      </div>
    );
  }

  return (
    <VolunteerEvaluationSummary summaries={summaries} projects={projects} />
  );
}
