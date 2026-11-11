"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";

export default function FillSurveyPage() {
  const params = useParams();
  const surveyId = Number(params?.id);

  const [survey, setSurvey] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const [respondentName, setRespondentName] = useState("");
  const [respondentEmail, setRespondentEmail] = useState("");
  const [answers, setAnswers] = useState<Record<number, number>>({});

  useEffect(() => {
    if (surveyId) {
      loadSurvey();
    }
  }, [surveyId]);

  async function loadSurvey() {
    setLoading(true);
    try {
      const data = await api.getSurvey(surveyId);
      setSurvey(data);
      setError("");
    } catch (e: any) {
      setError(e.message || "Failed to load survey");
    } finally {
      setLoading(false);
    }
  }

  function handleScoreSelect(questionId: number, score: number) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: score,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!survey) return;

    // Verify all questions answered
    const unanswered = survey.questions.filter((q: any) => !answers[q.id]);
    if (unanswered.length > 0) {
      setError("Please answer all questions before submitting.");
      return;
    }

    const payload = {
      respondent_name: respondentName || null,
      respondent_email: respondentEmail || null,
      answers: Object.entries(answers).map(([qId, score]) => ({
        question_id: Number(qId),
        score: Number(score),
      })),
    };

    try {
      await api.submitSurveyResponse(surveyId, payload);
      setSubmitted(true);
      setError("");
    } catch (e: any) {
      setError(e.message || "Failed to submit survey");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex items-center justify-center p-6">
        <p className="animate-pulse text-slate-500 font-medium">Loading survey form...</p>
      </div>
    );
  }

  if (error && !survey) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex items-center justify-center p-6">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 max-w-md text-center space-y-4">
          <span className="text-4xl">⚠️</span>
          <h2 className="text-xl font-bold text-[#1e2432]">Survey Not Found</h2>
          <p className="text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex items-center justify-center p-6">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 max-w-lg text-center space-y-4 shadow-2xl">
          <span className="text-5xl">🎉</span>
          <h2 className="text-2xl font-black text-[#1e2432]">Thank You!</h2>
          <p className="text-sm text-slate-700">
            Your indirect attainment feedback has been submitted successfully.
          </p>
        </div>
      </div>
    );
  }

  const likertLabels = [
    { score: 1, label: "1 - Poor" },
    { score: 2, label: "2 - Fair" },
    { score: 3, label: "3 - Good" },
    { score: 4, label: "4 - Very Good" },
    { score: 5, label: "5 - Excellent" },
  ];

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-4 sm:p-8 flex justify-center">
      <div className="w-full max-w-3xl space-y-6">
        {/* Survey Header */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-3 shadow-xl">
          <span className="px-3 py-1 text-[11px] font-extrabold uppercase rounded-lg bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30">
            {survey.kind.replace("_", " ")}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e2432] tracking-tight">{survey.title}</h1>
          {survey.description && (
            <p className="text-sm text-slate-700 leading-relaxed">{survey.description}</p>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm font-semibold">
            ⚠️ {error}
          </div>
        )}

        {/* Survey Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Respondent Info (Optional) */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4 shadow-lg">
            <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wide">Respondent Information (Optional)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Your Name</label>
                <input
                  type="text"
                  value={respondentName}
                  onChange={(e) => setRespondentName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Email Address</label>
                <input
                  type="email"
                  value={respondentEmail}
                  onChange={(e) => setRespondentEmail(e.target.value)}
                  placeholder="e.g. john@example.com"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-[#1e2432] focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Survey Questions List */}
          {survey.questions?.map((q: any, idx: number) => (
            <div key={q.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4 shadow-lg">
              <p className="text-base font-bold text-[#1e2432]">
                <span className="text-[#0D6EFD] font-black mr-2">{idx + 1}.</span>
                {q.prompt}
              </p>

              {/* Likert 1-5 Radio Options */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2">
                {likertLabels.map((item) => {
                  const isSelected = answers[q.id] === item.score;
                  return (
                    <button
                      type="button"
                      key={item.score}
                      onClick={() => handleScoreSelect(q.id, item.score)}
                      className={`p-3 rounded-xl border text-center transition-all text-xs font-bold ${
                        isSelected
                          ? "bg-[#0D6EFD] text-white border-blue-500 shadow-lg shadow-blue-500/30 scale-105"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <button
            type="submit"
            className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-base rounded-2xl shadow-xl shadow-blue-500/25 transition-all"
          >
            Submit Survey Response
          </button>
        </form>
      </div>
    </div>
  );
}
