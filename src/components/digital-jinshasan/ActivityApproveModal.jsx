import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Star } from "lucide-react";
import { ACTIVITY_BY_KEY } from "@/lib/digitalJinshasanUtils";

export default function ActivityApproveModal({
  target,
  onClose,
  getVolunteerName,
  saving,
  onSubmitApproval,
}) {
  const activityDef = target ? ACTIVITY_BY_KEY[target.activity.activity_key] : null;
  const criteria = activityDef?.criteria || [];

  const [scores, setScores] = useState([5, 5, 5, 5, 5]);
  const [additionalFeedback, setAdditionalFeedback] = useState("");

  useEffect(() => {
    if (target) {
      setScores([5, 5, 5, 5, 5]);
      setAdditionalFeedback("");
    }
  }, [target]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!target) return;
    onSubmitApproval({
      target,
      scores,
      criteria,
      additionalFeedback: additionalFeedback.trim() || null,
    });
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-white text-gray-900 max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
        <DialogHeader>
          <DialogTitle>
            Approve {target?.activity.activity_name} & 5-Star Rating
          </DialogTitle>
          <DialogDescription>
            Rate {getVolunteerName(target?.activity.preparer_id)} for{" "}
            <strong>{target?.activity.activity_name}</strong> on &ldquo;
            {target?.ticket.title}&rdquo; ({target?.ticket.ticket_code}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {criteria.map((criterion, idx) => (
            <div
              key={criterion.key}
              className="bg-gray-50 rounded-lg p-3 border border-gray-200"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900">
                  {idx + 1}. {criterion.label}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() =>
                        setScores((prev) =>
                          prev.map((val, i) => (i === idx ? star : val))
                        )
                      }
                      className="p-0.5 cursor-pointer"
                      aria-label={`Rate ${criterion.label} ${star} out of 5`}
                    >
                      <Star
                        className={`h-5 w-5 transition ${
                          star <= scores[idx]
                            ? "fill-amber-400 text-amber-400"
                            : "text-gray-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">{criterion.question}</p>
            </div>
          ))}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Additional Written Feedback (Optional)
            </label>
            <textarea
              rows={3}
              value={additionalFeedback}
              onChange={(e) => setAdditionalFeedback(e.target.value)}
              placeholder="Share appreciation, suggestions, or areas of improvement..."
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
            />
          </div>

          <DialogFooter>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {saving ? "Approving..." : "Approve & Submit Rating"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
