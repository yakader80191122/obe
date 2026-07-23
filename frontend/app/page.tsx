import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 relative overflow-hidden flex flex-col">
      {/* Dynamic Background Lighting Effects */}
      <div className="glow-effect top-[-100px] left-1/4"></div>
      <div className="glow-effect top-1/3 right-10 !bg-[radial-gradient(circle,rgba(236,72,153,0.15)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-10 left-10 !bg-[radial-gradient(circle,rgba(6,182,212,0.15)_0%,rgba(0,0,0,0)_70%)]"></div>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 pt-12 pb-20 flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full gradient-badge text-xs font-semibold text-purple-300 mb-8 border border-purple-500/20">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          Direct-Attainment Loop & AI Continuous Quality Improvement (CQI) Active
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold text-center tracking-tight leading-tight max-w-4xl mb-6">
          Direct Attainment & AI Remediation for <span className="gradient-text">Autonomous Arts & Science Colleges</span>
        </h1>

        <p className="text-lg md:text-xl text-slate-400 text-center max-w-2xl mb-10 leading-relaxed">
          Comprehensive direct-attainment tracking, question-level Bloom taxonomy diagnostics, and automated AI continuous quality improvement action plans.
        </p>

        {/* Quick Hub Navigation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full mt-4">
          <Link href="/org" className="glass-card rounded-2xl p-6 flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 text-2xl font-bold mb-4 group-hover:scale-110 transition-transform">
                🏢
              </div>
              <h3 className="text-xl font-bold text-white mb-2 group-hover:text-blue-400 transition-colors">Org Hierarchy</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Manage Departments, Programs, Regulations (RCS2024), and tenant structures.
              </p>
            </div>
            <div className="mt-6 flex items-center text-xs font-semibold text-blue-400">
              Configure Org →
            </div>
          </Link>

          <Link href="/courses" className="glass-card rounded-2xl p-6 flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 text-2xl font-bold mb-4 group-hover:scale-110 transition-transform">
                📚
              </div>
              <h3 className="text-xl font-bold text-white mb-2 group-hover:text-purple-400 transition-colors">Course & Matrix</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Define COs, Bloom taxonomy levels, and correlate CO-PO & CO-PSO articulation matrices.
              </p>
            </div>
            <div className="mt-6 flex items-center text-xs font-semibold text-purple-400">
              View Matrix →
            </div>
          </Link>

          <Link href="/assessments" className="glass-card rounded-2xl p-6 flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 text-2xl font-bold mb-4 group-hover:scale-110 transition-transform">
                📝
              </div>
              <h3 className="text-xl font-bold text-white mb-2 group-hover:text-indigo-400 transition-colors">Assessments & Marks</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Course-scoped mark grids, question Bloom tags, Excel bulk import, and student scoring.
              </p>
            </div>
            <div className="mt-6 flex items-center text-xs font-semibold text-indigo-400">
              Enter Marks →
            </div>
          </Link>

          <Link href="/users" className="glass-card rounded-2xl p-6 flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400 text-2xl font-bold mb-4 group-hover:scale-110 transition-transform">
                🔐
              </div>
              <h3 className="text-xl font-bold text-white mb-2 group-hover:text-pink-400 transition-colors">Users & Access</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Role management for IQAC, HOD, and Faculty with course assignment enforcement.
              </p>
            </div>
            <div className="mt-6 flex items-center text-xs font-semibold text-pink-400">
              Manage Access →
            </div>
          </Link>
        </div>

        {/* Live System Status Widget */}
        <div className="w-full glass-panel rounded-2xl p-8 mt-12 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping"></div>
            <div>
              <h4 className="text-base font-bold text-white">System Environment & API Connection</h4>
              <p className="text-xs text-slate-400">Backend API URL: <code className="text-blue-300 font-mono">http://localhost:8000</code></p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors border border-slate-700"
            >
              Go to Login Page
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-8 px-6 text-center text-xs text-slate-500">
        OBE Platform &bull; Autonomous Arts & Science Colleges Direct-Attainment SaaS Engine
      </footer>
    </div>
  );
}

