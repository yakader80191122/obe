"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface QuestionInput {
  prompt: string;
  co_id?: number;
  order: number;
}

export default function SurveysPage() {
  const [surveys, setSurveys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("course_exit");
  const [questions, setQuestions] = useState<QuestionInput[]>([
    { prompt: "Rate your ability to apply Course Outcomes", order: 1 },
  ]);

  useEffect(() => {
    loadSurveys();
  }, []);

  async function loadSurveys() {
    setLoading(true);
    try {
      const res = await api.listSurveys();
      setSurveys(res);
      setError("");
    } catch (e: any) {
      setError(e.message || "Failed to load surveys");
    } finally {
      setLoading(false);
    }
  }

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      { prompt: "", order: prev.length + 1 },
    ]);
  }

  function updateQuestion(idx: number, prompt: string) {
    setQuestions((prev) => {
      const copy = [...prev];
      copy[idx].prompt = prompt;
      return copy;
    });
  }

  function removeQuestion(idx: number) {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    try {
      await api.createSurvey({
        title,
        description,
        kind,
        questions: questions.filter((q) => q.prompt.trim().length > 0),
      });
      setSuccess("Survey created successfully!");
      setShowModal(false);
      setTitle("");
      setDescription("");
      setQuestions([{ prompt: "Rate your outcome achievement", order: 1 }]);
      loadSurveys();
    } catch (err: any) {
      setError(err.message || "Failed to create survey");
    }
  }

  async function toggleStatus(surveyId: number, currentStatus: string) {
    const isPub = String(currentStatus).toLowerCase() === "published";
    const nextStatus = isPub ? "closed" : "published";
    try {
      await api.updateSurveyStatus(surveyId, nextStatus);
      setSuccess(`Survey status updated to ${nextStatus.toUpperCase()}`);
      loadSurveys();
    } catch (err: any) {
      setError(err.message || "Failed to update status");
    }
  }

  const [responsesModalSurvey, setResponsesModalSurvey] = useState<any | null>(null);
  const [responsesList, setResponsesList] = useState<any[]>([]);
  const [responsesLoading, setResponsesLoading] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<number | null>(null);

  async function handleDispatch(surveyId: number, surveyTitle: string) {
    setDispatchingId(surveyId);
    try {
      const res = await api.dispatchSurvey(surveyId);
      setSuccess(`📲 Dispatched survey link to ${res.dispatched_count} enrolled students via SMS & Email!`);
    } catch (err: any) {
      setError(err.message || "Failed to dispatch survey");
    } finally {
      setDispatchingId(null);
    }
  }

  async function handleViewResponses(survey: any) {
    setResponsesModalSurvey(survey);
    setResponsesLoading(true);
    try {
      const data = await api.getSurveyResponses(survey.id);
      setResponsesList(data);
    } catch (err: any) {
      setError(err.message || "Failed to load responses");
    } finally {
      setResponsesLoading(false);
    }
  }

  function copyPublicUrl(id: number) {
    const url = `${window.location.origin}/surveys/${id}/fill`;
    navigator.clipboard.writeText(url);
    setSuccess("Public survey link copied to clipboard!");
  }

  async function handleDelete(surveyId: number, surveyTitle: string) {
    if (!confirm(`Are you sure you want to delete "${surveyTitle}"? This will permanently delete all associated questions and responses.`)) {
      return;
    }
    try {
      await api.deleteSurvey(surveyId);
      setSuccess(`Survey "${surveyTitle}" deleted successfully.`);
      loadSurveys();
    } catch (err: any) {
      setError(err.message || "Failed to delete survey");
    }
  }


  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-[#1e2432] tracking-tight flex items-center gap-2">
            📋 Indirect Attainment Surveys
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Build Likert 1–5 scale surveys for Course Exit, Graduate Exit, Alumni & Employer feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/attainment?tab=config"
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#423A8E] font-bold text-xs transition-all flex items-center gap-1.5"
          >
            <span>⚙️</span> Configure Indirect Formula
          </Link>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2"
          >
            <span>➕</span> Create New Survey
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm font-semibold flex items-center justify-between">
          <span>⚠️ {error}</span>
          <button onClick={() => setError("")} className="text-red-400 hover:text-[#1e2432]">✕</button>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-sm font-semibold flex items-center justify-between">
          <span>✅ {success}</span>
          <button onClick={() => setSuccess("")} className="text-[#198754] hover:text-[#1e2432]">✕</button>
        </div>
      )}

      {/* Survey Cards */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 animate-pulse">Loading surveys...</div>
      ) : surveys.length === 0 ? (
        <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-2xl">
          <p className="text-slate-500 text-base font-medium">No indirect attainment surveys created yet.</p>
          <button
            onClick={() => setShowModal(true)}
            className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#0D6EFD] font-semibold text-sm rounded-xl transition-all"
          >
            Create Your First Survey
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {surveys.map((s) => {
            const isPub = String(s.status).toLowerCase() === "published";
            return (
              <div
                key={s.id}
                className="bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-2xl p-5 space-y-4 shadow-xl flex flex-col justify-between transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 text-[11px] font-extrabold uppercase rounded-lg bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30">
                      {s.kind.replace("_", " ")}
                    </span>
                    <span
                      className={`px-2.5 py-1 text-[11px] font-extrabold uppercase rounded-lg border ${
                        isPub
                          ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                          : "bg-slate-100 text-slate-500 border-slate-300"
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[#1e2432] tracking-tight">{s.title}</h3>
                  {s.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{s.description}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Questions: {s.questions?.length || 0}</span>
                    <span>Responses: <strong className="text-[#198754] font-bold">{s.response_count || 0}</strong></span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => copyPublicUrl(s.id)}
                        className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                      >
                        🔗 Copy Link
                      </button>
                      <button
                        onClick={() => handleDispatch(s.id, s.title)}
                        disabled={dispatchingId === s.id}
                        className="flex-1 py-2 px-3 bg-[#423A8E]/10 hover:bg-[#423A8E]/20 text-[#423A8E] border border-[#423A8E]/30 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                        title="Dispatch survey link to enrolled students via SMS & Email"
                      >
                        {dispatchingId === s.id ? "Sending..." : "📱 Dispatch SMS/Email"}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleViewResponses(s)}
                        className="flex-1 py-2 px-3 bg-[#0D6EFD]/10 hover:bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                      >
                        👥 View Responses ({s.response_count || 0})
                      </button>
                      <button
                        onClick={() => toggleStatus(s.id, s.status)}
                        className={`py-2 px-3 font-bold text-xs rounded-xl transition-all ${
                          isPub
                            ? "bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 border border-amber-500/30"
                            : "bg-[#198754]/10 hover:bg-emerald-500/25 text-[#198754] border border-[#198754]/30"
                        }`}
                      >
                        {isPub ? "Close" : "Publish"}
                      </button>
                      <button
                        onClick={() => handleDelete(s.id, s.title)}
                        className="py-2 px-3 bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 font-bold text-xs rounded-xl transition-all"
                        title="Delete Survey"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal for Viewing Responses */}
      {responsesModalSurvey && (
        <div className="fixed inset-0 z-50 bg-slate-50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl w-full max-w-3xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#1e2432]">
                  Responses for "{responsesModalSurvey.title}"
                </h2>
                <p className="text-xs text-slate-500">
                  Total Submissions: {responsesList.length}
                </p>
              </div>
              <button
                onClick={() => setResponsesModalSurvey(null)}
                className="text-slate-500 hover:text-[#1e2432]"
              >
                ✕
              </button>
            </div>

            {responsesLoading ? (
              <div className="p-8 text-center text-slate-500 animate-pulse">
                Loading responses...
              </div>
            ) : responsesList.length === 0 ? (
              <div className="p-8 text-center text-slate-500 italic">
                No responses submitted for this survey yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase font-bold">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Respondent Name</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Submitted At</th>
                      <th className="py-2.5 px-3">Ratings Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {responsesList.map((r: any, idx: number) => {
                      const avgScore =
                        r.answers && r.answers.length > 0
                          ? (
                              r.answers.reduce((acc: number, a: any) => acc + a.score, 0) /
                              r.answers.length
                            ).toFixed(1)
                          : "—";

                      return (
                        <tr key={r.id} className="hover:bg-slate-100">
                          <td className="py-3 px-3 text-slate-500 font-mono">{idx + 1}</td>
                          <td className="py-3 px-3 font-bold text-[#1e2432]">
                            {r.respondent_name || "Anonymous Student"}
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-mono">
                            {r.respondent_email || "N/A"}
                          </td>
                          <td className="py-3 px-3 text-slate-500 font-mono">
                            {new Date(r.created_at).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded-lg bg-[#198754]/10 text-[#198754] border border-[#198754]/30 font-bold font-mono">
                              Avg Likert: {avgScore} / 5.0
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                onClick={() => setResponsesModalSurvey(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}




      {/* Modal for Creating New Survey */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-[#1e2432]">Create Indirect Attainment Survey</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-500 hover:text-[#1e2432]">✕</button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Survey Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Course Exit Survey - CS501"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Survey Type</label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                  >
                    <option value="course_exit">Course Exit Survey</option>
                    <option value="graduate_exit">Graduate Exit Survey</option>
                    <option value="alumni">Alumni Feedback Survey</option>
                    <option value="employer">Employer Feedback Survey</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Description (Optional)</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description for respondents"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Survey Questions Section */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 uppercase">Survey Questions (Likert 1-5 Rating)</label>
                  <button
                    type="button"
                    onClick={addQuestion}
                    className="text-xs text-[#0D6EFD] font-bold hover:underline"
                  >
                    + Add Question
                  </button>
                </div>

                {questions.map((q, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-bold w-6">{idx + 1}.</span>
                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => updateQuestion(idx, e.target.value)}
                      placeholder="e.g. Rate your confidence in designing algorithms (1 = Poor, 5 = Excellent)"
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                      required
                    />
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="text-red-400 hover:text-red-300 text-sm p-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0D6EFD] hover:bg-[#0b5ed7] text-white font-bold text-sm rounded-xl shadow-lg shadow-blue-500/25"
                >
                  Save & Draft Survey
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
