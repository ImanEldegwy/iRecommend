import type { Dict } from "@/lib/i18n";
import type { ReportLabels } from "@/components/report-button";

export function reportLabels(t: Dict): ReportLabels {
  return { report: t.privacy.report, hint: t.privacy.reportHint, reason: t.privacy.reportReason, send: t.privacy.reportSend, done: t.privacy.reported };
}
