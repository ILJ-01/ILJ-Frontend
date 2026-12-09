import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export default function FinalQcHandoverModal({
  target,
  onClose,
  nextInfo,
  getVolunteerName,
  saving,
  onConfirmClose,
}) {
  const [finalQcNotes, setFinalQcNotes] = useState("");
  const [handoverNotes, setHandoverNotes] = useState("");

  useEffect(() => {
    if (target) {
      setFinalQcNotes(target.final_qc_notes || "");
      setHandoverNotes(target.handover_notes || "");
    }
  }, [target]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!target) return;
    onConfirmClose({
      ticket: target,
      finalQcNotes: finalQcNotes.trim() || null,
      handoverNotes: handoverNotes.trim() || null,
    });
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-white text-gray-900 max-w-md shadow-2xl border border-gray-200">
        <DialogHeader>
          <DialogTitle>Final Quality Check & Pod Closure</DialogTitle>
          <DialogDescription>
            Confirm final quality check of the complete output for &ldquo;
            {target?.title}&rdquo; ({target?.ticket_code}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {nextInfo ? (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-xs text-purple-900 space-y-1">
              <p>
                <strong>Action:</strong> Close Digital Jinshasan stage &amp;
                forward to <strong>{nextInfo.nextPod.project_title}</strong>
              </p>
              <p>
                <strong>Next Pod Head:</strong>{" "}
                {nextInfo.headVol
                  ? getVolunteerName(nextInfo.headVol.id)
                  : "Not assigned"}
              </p>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900">
              All selected pod stages are complete. Confirming final quality
              check will mark this ticket as{" "}
              <strong>Project Completed</strong>.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Final Quality Check Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={finalQcNotes}
              onChange={(e) => setFinalQcNotes(e.target.value)}
              placeholder="Any final verification or refinement notes..."
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
            />
          </div>

          {nextInfo && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Handover Notes for Next Pod (Optional)
              </label>
              <textarea
                rows={2}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="Instructions or context for the next pod..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>
          )}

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
              className={`px-4 py-2 rounded-lg text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50 ${
                nextInfo
                  ? "bg-purple-600 hover:bg-purple-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {saving
                ? "Saving..."
                : nextInfo
                ? "Close Stage & Forward"
                : "Mark Project Completed"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
