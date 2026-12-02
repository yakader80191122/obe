import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] py-12 px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 md:p-10 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-extrabold">CampusPulse Terms of Service</h1>
          <Link href="/" className="text-xs font-bold text-[#423A8E] hover:underline">
            ← Back to Home
          </Link>
        </div>
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p>
            <strong>1. Multi-Tenant Institutional Licensing:</strong> CampusPulse provides cloud Campus ERP and Outcome-Based Education (OBE) software on an annual or monthly institutional subscription basis. Each subscribing institution receives an isolated workspace partitioned by tenant identifier.
          </p>
          <p>
            <strong>2. Institutional Data Ownership:</strong> All student records, academic curricula, assessment marks, attainment logs, HR records, and financial receipts uploaded by an institution remain the sole intellectual property of that institution.
          </p>
          <p>
            <strong>3. Acceptable Use &amp; Account Responsibility:</strong> Administrators are responsible for assigning appropriate Role-Based Access Control (RBAC) permissions to staff, students, and parents and keeping login credentials confidential.
          </p>
          <p>
            <strong>4. Accreditation Support Disclaimer:</strong> CampusPulse automates NBA SAR, NAAC SSR, NIRF, and Course File calculations strictly from institutional marks and survey inputs; final regulatory submissions remain verified and attested by the institution&apos;s IQAC and leadership.
          </p>
        </div>
      </div>
    </div>
  );
}
