import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] py-12 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 md:p-10 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-extrabold">CampusPulse Privacy Policy</h1>
          <Link href="/" className="text-xs font-bold text-[#423A8E] hover:underline">
            ← Back to Home
          </Link>
        </div>
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p>
            <strong>1. Data Collection Scope:</strong> CampusPulse processes institutional educational records (student enrollment, attendance, exam marks, fee ledgers, faculty credentials, and statutory documents) solely as a data processor on behalf of the subscribing school, college, or university.
          </p>
          <p>
            <strong>2. Zero Cross-Tenant Sharing:</strong> Institutional datasets are logically partitioned by tenant (`college_id`). Student, parent, and faculty data from one institution is never shared with, sold to, or visible to any other tenant.
          </p>
          <p>
            <strong>3. AI Processing Safeguards:</strong> When institutions enable optional AI features (remedial tasks, CQI suggestions, SSR narrative drafting), prompts exclude sensitive personal banking or government ID numbers and focus on aggregate curriculum outcomes and topic diagnostics.
          </p>
          <p>
            <strong>4. Retention &amp; Deletion:</strong> Institutions may export their data (.xlsx / Course File ZIP) at any time and request full tenant data archival or deletion upon contract termination.
          </p>
        </div>
      </div>
    </div>
  );
}
