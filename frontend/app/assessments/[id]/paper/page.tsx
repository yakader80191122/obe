"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type CO = { id: number; code: string; statement?: string; bloom?: string };

type QuestionItem = {
  id: number | null;
  co_id: number;
  number: string;
  max_marks: number;
  bloom: string;
  text: string;
  section: string;
  choice_group: string;
  unit: string;
};

export default function QuestionPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const assessmentId = Number(id);

  // Metadata & Config States
  const [assessment, setAssessment] = useState<any>(null);
  const [course, setCourse] = useState<any>(null);
  const [cos, setCos] = useState<CO[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"editor" | "preview" | "copilot">("editor");

  // Question Paper Layout Details
  const [collegeName, setCollegeName] = useState("KONGU ARTS AND SCIENCE COLLEGE (AUTONOMOUS)");
  const [affiliationText, setAffiliationText] = useState("(Affiliated to Bharathiar University, Coimbatore | Approved by UGC)");
  const [departmentName, setDepartmentName] = useState("DEPARTMENT OF COMPUTER SCIENCE");
  const [examName, setExamName] = useState("Continuous Assessment Test - I (CAT-I)");
  const [duration, setDuration] = useState("2 Hours");
  const [instructions, setInstructions] = useState("Answer all questions in Section A, and either (a) or (b) from each question in Section B.");
  const [maxObtainMarks, setMaxObtainMarks] = useState(50);

  // AI Co-Pilot States
  const [pastedPaperText, setPastedPaperText] = useState("");
  const [uploadedPaperFile, setUploadedPaperFile] = useState<File | null>(null);
  const [taggingLoading, setTaggingLoading] = useState(false);
  const [parsedQuestions, setParsedQuestions] = useState<any[]>([]);

  const [selectedCoIdGen, setSelectedCoIdGen] = useState<number | "">("");
  const [selectedBloomGen, setSelectedBloomGen] = useState("k3");
  const [selectedTypeGen, setSelectedTypeGen] = useState("mcq");
  const [selectedDifficultyGen, setSelectedDifficultyGen] = useState("medium");
  const [generatedCount, setGeneratedCount] = useState(3);
  const [generatedQuestions, setGeneratedQuestions] = useState<any[]>([]);
  const [generatingLoading, setGeneratingLoading] = useState(false);

  // Loading initial data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const asm = await api.getAssessment(assessmentId);
      setAssessment(asm);
      setDuration(asm.duration || "2 Hours");
      setInstructions(asm.instructions || "Answer all questions in Section A, and either (a) or (b) from each question in Section B.");
      setExamName(asm.name || "Continuous Assessment Test");

      if (asm.course_id) {
        const c = await api.getCourse(asm.course_id);
        setCourse(c);
        const coList = await api.listCos(asm.course_id);
        setCos(coList);
        if (coList.length > 0) {
          setSelectedCoIdGen(coList[0].id);
        }
      }

      const qList = await api.listQuestions(assessmentId);
      if (qList && qList.length > 0) {
        setQuestions(
          qList.map((q: any) => ({
            id: q.id,
            co_id: q.co_id,
            number: q.number,
            max_marks: q.max_marks,
            bloom: q.bloom,
            text: q.text || "",
            section: q.section || "Section A",
            choice_group: q.choice_group || "",
            unit: q.unit || "",
          }))
        );
      } else {
        // Pre-populate with a default question if empty
        setQuestions([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // AI Co-Pilot Handlers
  const handleSmartTag = async () => {
    if (!course) return;
    setTaggingLoading(true);
    setParsedQuestions([]);
    try {
      const res = await api.aiSmartTag(course.id, pastedPaperText, uploadedPaperFile || undefined);
      setParsedQuestions(res);
    } catch (e: any) {
      alert("Failed to analyze exam paper: " + e.message);
    } finally {
      setTaggingLoading(false);
    }
  };

  const handleGenerateQuestions = async () => {
    if (!course || !selectedCoIdGen) return;
    setGeneratingLoading(true);
    setGeneratedQuestions([]);
    try {
      const res = await api.aiGenerateQuestions(course.id, {
        co_id: Number(selectedCoIdGen),
        bloom: selectedBloomGen,
        type: selectedTypeGen,
        difficulty: selectedDifficultyGen,
        count: generatedCount,
      });
      setGeneratedQuestions(res);
    } catch (e: any) {
      alert("Failed to generate questions: " + e.message);
    } finally {
      setGeneratingLoading(false);
    }
  };

  const applyParsedQuestions = (replace: boolean) => {
    if (parsedQuestions.length === 0) return;

    const mapped = parsedQuestions.map((pq) => ({
      id: null,
      co_id: pq.co_id,
      number: pq.number,
      max_marks: pq.max_marks,
      bloom: pq.bloom,
      text: pq.text,
      section: pq.section || "Section A",
      choice_group: pq.choice_group || "",
      unit: pq.unit || "",
    }));

    if (replace) {
      if (confirm("Are you sure you want to replace all current questions on this paper? This will discard any unsaved questions on the builder grid.")) {
        setQuestions(mapped);
        setMode("editor");
      }
    } else {
      setQuestions((prev) => [...prev, ...mapped]);
      setMode("editor");
    }
  };

  const addGeneratedQuestion = (gq: any) => {
    if (cos.length === 0) return;
    const coId = Number(selectedCoIdGen) || cos[0].id;
    
    const num = `Q${questions.length + 1}`;
    
    const newQ: QuestionItem = {
      id: null,
      co_id: coId,
      number: num,
      max_marks: gq.max_marks || 5,
      bloom: gq.bloom,
      text: gq.text,
      section: selectedTypeGen === "case_study" ? "Section B" : "Section A",
      choice_group: "",
      unit: "",
    };

    setQuestions((prev) => [...prev, newQ]);
    alert(`Added ${num} to the paper builder!`);
  };

  // Pattern Presets
  const applyPreset = (presetType: "cat" | "semester" | "clear") => {
    if (cos.length === 0) {
      alert("No Course Outcomes (COs) available for this course to construct preset questions.");
      return;
    }

    if (presetType === "clear") {
      setQuestions([]);
      return;
    }

    const defaultCoId = cos[0].id;
    const defaultBloom = cos[0].bloom || "k1";

    if (presetType === "cat") {
      setExamName("Continuous Assessment Test - I (CAT-I)");
      setDuration("2 Hours");
      setMaxObtainMarks(50);
      setInstructions("Answer all questions in Section A. Answer either (a) or (b) for each question in Section B.");

      const presetQs: QuestionItem[] = [];

      // Section A: 5 questions of 2 marks
      for (let i = 1; i <= 5; i++) {
        const coIdx = Math.min(i - 1, cos.length - 1);
        presetQs.push({
          id: null,
          number: `${i}`,
          max_marks: 2,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k1",
          text: `Explain standard question concept ${i}.`,
          section: "Section A",
          choice_group: "",
          unit: `Unit ${coIdx + 1}`,
        });
      }

      // Section B: 5 choice questions of 8 marks (6a or 6b, etc.)
      for (let i = 1; i <= 5; i++) {
        const qNum = 5 + i;
        const coIdx = Math.min(i - 1, cos.length - 1);
        const unitLabel = `Unit ${coIdx + 1}`;
        presetQs.push({
          id: null,
          number: `${qNum}a`,
          max_marks: 8,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k2",
          text: `Discuss in detail the principal mechanism for concept ${qNum} (a).`,
          section: "Section B",
          choice_group: `cg_${qNum}`,
          unit: unitLabel,
        });
        presetQs.push({
          id: null,
          number: `${qNum}b`,
          max_marks: 8,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k3",
          text: `Illustrate the implementation details with an example for concept ${qNum} (b).`,
          section: "Section B",
          choice_group: `cg_${qNum}`,
          unit: unitLabel,
        });
      }
      setQuestions(presetQs);
    } else if (presetType === "semester") {
      setExamName("Semester End Examination");
      setDuration("3 Hours");
      setMaxObtainMarks(100);
      setInstructions("Answer all questions in Section A. Answer either (a) or (b) for each question in Section B.");

      const presetQs: QuestionItem[] = [];

      // Section A: 10 questions of 2 marks
      for (let i = 1; i <= 10; i++) {
        const coIdx = Math.min(Math.floor((i - 1) / 2), cos.length - 1);
        presetQs.push({
          id: null,
          number: `${i}`,
          max_marks: 2,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k1",
          text: `Define concept terminology ${i}.`,
          section: "Section A",
          choice_group: "",
          unit: `Unit ${coIdx + 1}`,
        });
      }

      // Section B: 5 choice questions of 16 marks
      for (let i = 1; i <= 5; i++) {
        const qNum = 10 + i;
        const coIdx = Math.min(i - 1, cos.length - 1);
        const unitLabel = `Unit ${coIdx + 1}`;
        presetQs.push({
          id: null,
          number: `${qNum}a`,
          max_marks: 16,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k3",
          text: `Explain the deep architectural principles of system element ${i} (a).`,
          section: "Section B",
          choice_group: `cg_${qNum}`,
          unit: unitLabel,
        });
        presetQs.push({
          id: null,
          number: `${qNum}b`,
          max_marks: 16,
          co_id: cos[coIdx].id,
          bloom: cos[coIdx].bloom || "k4",
          text: `Compare and evaluate different solutions for system design problem ${i} (b).`,
          section: "Section B",
          choice_group: `cg_${qNum}`,
          unit: unitLabel,
        });
      }
      setQuestions(presetQs);
    }
  };

  // Handlers for modifying questions list manually
  const addQuestion = (sectionName = "Section A") => {
    if (cos.length === 0) {
      alert("Please define Course Outcomes (COs) first before adding questions.");
      return;
    }
    const defaultCo = cos[0];
    const newQ: QuestionItem = {
      id: null,
      number: `Q${questions.length + 1}`,
      max_marks: 5,
      co_id: defaultCo.id,
      bloom: defaultCo.bloom || "k1",
      text: "",
      section: sectionName,
      choice_group: "",
      unit: "",
    };
    setQuestions((prev) => [...prev, newQ]);
  };

  const updateQuestionField = (index: number, field: keyof QuestionItem, value: any) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i === index) {
          const updated = { ...q, [field]: value };
          // If changing CO, auto-sync Bloom level
          if (field === "co_id") {
            const selectedCo = cos.find((c) => c.id === Number(value));
            if (selectedCo && selectedCo.bloom) {
              updated.bloom = selectedCo.bloom;
            }
          }
          return updated;
        }
        return q;
      })
    );
  };

  const deleteQuestion = (index: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  // OBE Calculations & Metrics
  const grossMarks = questions.reduce((acc, q) => acc + q.max_marks, 0);

  // Group questions by section
  const sectionsMap: Record<string, QuestionItem[]> = {};
  questions.forEach((q) => {
    if (!sectionsMap[q.section]) {
      sectionsMap[q.section] = [];
    }
    sectionsMap[q.section].push(q);
  });

  // Calculate CO distribution
  const coDistribution: Record<number, { code: string; marks: number }> = {};
  cos.forEach((co) => {
    coDistribution[co.id] = { code: co.code, marks: 0 };
  });
  questions.forEach((q) => {
    if (coDistribution[q.co_id]) {
      coDistribution[q.co_id].marks += q.max_marks;
    }
  });

  // Calculate Bloom level distribution
  const bloomDistribution: Record<string, number> = {
    k1: 0,
    k2: 0,
    k3: 0,
    k4: 0,
    k5: 0,
    k6: 0,
  };
  questions.forEach((q) => {
    const key = q.bloom.toLowerCase();
    if (bloomDistribution[key] !== undefined) {
      bloomDistribution[key] += q.max_marks;
    }
  });

  // Save changes
  const handleSavePaper = async () => {
    setSaving(true);
    try {
      // 1. Update assessment details
      await api.updateAssessment(assessmentId, {
        name: examName,
        duration: duration,
        instructions: instructions,
      });

      // 2. Save batch questions
      const formattedQs = questions.map((q) => ({
        id: q.id,
        co_id: q.co_id,
        number: q.number,
        max_marks: q.max_marks,
        bloom: q.bloom,
        text: q.text,
        section: q.section,
        choice_group: q.choice_group || null,
        unit: q.unit || null,
      }));

      await api.batchSaveQuestions(assessmentId, formattedQs);
      alert("✓ Question Paper schema and details saved successfully!");
      loadData(); // reload fresh state
    } catch (err: any) {
      alert(`Error saving: ${err.message || String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="h-10 w-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-400">Loading exam & course outcomes data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden">
      {/* Dynamic Printing Style Sheet */}
      <style>{`
        @media print {
          body {
            background-color: white !important;
            color: black !important;
          }
          .no-print {
            display: none !important;
          }
          .print-paper-page {
            background: white !important;
            color: black !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .print-paper-page * {
            color: black !important;
            border-color: #333 !important;
          }
          .print-double-border {
            border-bottom: 3px double black !important;
          }
        }
      `}</style>

      {/* Ambient Glows */}
      <div className="glow-effect top-20 right-1/4 !bg-[radial-gradient(circle,rgba(16,185,129,0.12)_0%,rgba(0,0,0,0)_70%)] no-print"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        
        {/* Navigation & Header */}
        <div className="flex justify-between items-center no-print">
          <Link
            href="/assessments"
            className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
          >
            ← Back to Assessments
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800">
              <button
                onClick={() => setMode("editor")}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  mode === "editor"
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                ✏️ Builder
              </button>
              <button
                onClick={() => setMode("preview")}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  mode === "preview"
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                📄 Preview
              </button>
              <button
                onClick={() => setMode("copilot")}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  mode === "copilot"
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                🤖 AI Co-Pilot
              </button>
            </div>
            <button
              onClick={handleSavePaper}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md shadow-emerald-600/30 disabled:opacity-50"
            >
              {saving ? "Saving..." : "💾 Save Paper"}
            </button>
          </div>
        </div>

        {/* Course Info Panel */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                {course?.code}
              </span>
              <h1 className="text-xl font-extrabold text-white tracking-tight">
                {course?.title}
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Regulation: {course?.regulation_code || "Autonomous R-2024"} | Semester {course?.semester} | Credits: {course?.credits}
            </p>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="text-right">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Exam Scheme</p>
              <p className="text-sm font-bold text-slate-200">{examName}</p>
            </div>
            <div className="h-10 w-px bg-slate-850"></div>
            <div className="text-right">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Max Marks</p>
              <p className="text-sm font-bold text-emerald-400">{maxObtainMarks} Marks</p>
            </div>
          </div>
        </header>

        {/* EDITOR MODE */}
        {mode === "editor" && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 no-print">
            
            {/* Left 3 Columns: Editor Panel */}
            <div className="lg:col-span-3 space-y-6">
              
              {/* Paper Details Config Form */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">1. Exam Paper Specifications</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">College/Institution Header Name</label>
                    <input
                      type="text"
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Affiliation / Sub-Header Note</label>
                    <input
                      type="text"
                      value={affiliationText}
                      onChange={(e) => setAffiliationText(e.target.value)}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Department Name</label>
                    <input
                      type="text"
                      value={departmentName}
                      onChange={(e) => setDepartmentName(e.target.value)}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Exam Description Title</label>
                    <input
                      type="text"
                      value={examName}
                      onChange={(e) => setExamName(e.target.value)}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Duration</label>
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Maximum Obtainable Marks</label>
                    <input
                      type="number"
                      value={maxObtainMarks}
                      onChange={(e) => setMaxObtainMarks(Number(e.target.value))}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Special Paper Instructions</label>
                    <textarea
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      rows={2}
                      className="w-full px-4.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Preset Shortcuts */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-3.5">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">2. Pattern Preset Templates</h2>
                  <span className="text-[10px] font-bold text-slate-500">Accelerate generation setup</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => applyPreset("cat")}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-950 border border-slate-850 hover:border-emerald-500 text-emerald-400 hover:bg-emerald-500/5 transition-all flex items-center gap-1.5"
                  >
                    📝 Apply Continuous Assessment (CAT) Pattern
                  </button>
                  <button
                    onClick={() => applyPreset("semester")}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-950 border border-slate-850 hover:border-emerald-500 text-cyan-400 hover:bg-cyan-500/5 transition-all flex items-center gap-1.5"
                  >
                    🎓 Apply Semester End Exam Pattern
                  </button>
                  <button
                    onClick={() => applyPreset("clear")}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/25 transition-all flex items-center gap-1.5"
                  >
                    🗑️ Clear Grid
                  </button>
                </div>
              </div>

              {/* Questions Definition Grid */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">3. Question Builder Grid</h2>
                  <div className="flex gap-2">
                    <button
                      onClick={() => addQuestion("Section A")}
                      className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-600/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-600/25 transition-all"
                    >
                      + Add to Sec A
                    </button>
                    <button
                      onClick={() => addQuestion("Section B")}
                      className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold bg-cyan-600/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-600/25 transition-all"
                    >
                      + Add to Sec B
                    </button>
                  </div>
                </div>

                {questions.length === 0 ? (
                  <div className="text-center py-16 border border-dashed border-slate-800 rounded-2xl bg-slate-950/20">
                    <span className="text-4xl">📄</span>
                    <h3 className="text-sm font-bold text-slate-300 mt-3">No Questions Mapped Yet</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      Choose an exam preset from the templates above or add individual question cells manually using the top buttons.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {questions.map((q, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-850 hover:border-slate-800/80 transition-all flex flex-col md:flex-row gap-4 items-start"
                      >
                        {/* Number & Section */}
                        <div className="grid grid-cols-2 md:flex md:flex-col gap-2 shrink-0 w-full md:w-28">
                          <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Q. Num</label>
                            <input
                              type="text"
                              value={q.number}
                              onChange={(e) => updateQuestionField(idx, "number", e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white uppercase text-center font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Section</label>
                            <select
                              value={q.section}
                              onChange={(e) => updateQuestionField(idx, "section", e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200"
                            >
                              <option value="Section A">Sec A</option>
                              <option value="Section B">Sec B</option>
                              <option value="Section C">Sec C</option>
                            </select>
                          </div>
                        </div>

                        {/* Question Text */}
                        <div className="flex-1 w-full">
                          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Question Description / Text</label>
                          <textarea
                            value={q.text}
                            onChange={(e) => updateQuestionField(idx, "text", e.target.value)}
                            placeholder="Type the actual question text here..."
                            rows={2}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none resize-none"
                          />
                        </div>

                        {/* Bloom, CO, Marks */}
                        <div className="grid grid-cols-3 md:flex gap-2 w-full md:w-auto md:items-start shrink-0">
                          <div className="w-full md:w-16">
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Marks</label>
                            <input
                              type="number"
                              min={1}
                              value={q.max_marks}
                              onChange={(e) => updateQuestionField(idx, "max_marks", Number(e.target.value))}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white text-center font-bold"
                            />
                          </div>

                          <div className="w-full md:w-20">
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">CO Map</label>
                            <select
                              value={q.co_id}
                              onChange={(e) => updateQuestionField(idx, "co_id", Number(e.target.value))}
                              className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200"
                            >
                              {cos.map((co) => (
                                <option key={co.id} value={co.id}>
                                  {co.code}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="w-full md:w-16">
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Bloom</label>
                            <select
                              value={q.bloom}
                              onChange={(e) => updateQuestionField(idx, "bloom", e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 uppercase font-mono"
                            >
                              <option value="k1">K1</option>
                              <option value="k2">K2</option>
                              <option value="k3">K3</option>
                              <option value="k4">K4</option>
                              <option value="k5">K5</option>
                              <option value="k6">K6</option>
                            </select>
                          </div>
                        </div>

                        {/* Unit & Choice Group & Actions */}
                        <div className="flex md:flex-col gap-2 w-full md:w-24 justify-between items-end md:items-stretch">
                          <div className="flex gap-2">
                            <div className="w-12">
                              <label className="block text-[8px] font-bold text-slate-600 uppercase mb-0.5">Unit</label>
                              <input
                                type="text"
                                placeholder="U1"
                                value={q.unit}
                                onChange={(e) => updateQuestionField(idx, "unit", e.target.value)}
                                className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-850 text-[10px] text-white text-center font-mono"
                              />
                            </div>
                            <div className="w-12">
                              <label className="block text-[8px] font-bold text-slate-600 uppercase mb-0.5">Choice</label>
                              <input
                                type="text"
                                placeholder="cg_1"
                                value={q.choice_group}
                                onChange={(e) => updateQuestionField(idx, "choice_group", e.target.value)}
                                className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-850 text-[10px] text-white text-center font-mono"
                              />
                            </div>
                          </div>

                          <button
                            onClick={() => deleteQuestion(idx)}
                            className="px-2.5 py-1 rounded bg-rose-500/10 border border-rose-500/20 text-[10px] text-rose-400 hover:bg-rose-500/25 transition-all text-center self-end md:self-stretch"
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right 1 Column: OBE Metrics / Validation Panels */}
            <div className="lg:col-span-1 space-y-6">
              
              {/* OBE Summary stats */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">OBE Blueprint Check</h3>
                
                <div className="space-y-3">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Total Mapped Questions</span>
                    <span className="font-mono font-bold text-white">{questions.length}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Gross Map Marks</span>
                    <span className="font-mono font-bold text-white">{grossMarks} Marks</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Max Obtainable Marks</span>
                    <span className="font-mono font-bold text-emerald-400">{maxObtainMarks} Marks</span>
                  </div>
                  
                  {grossMarks < maxObtainMarks && questions.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-300 leading-normal">
                      ⚠️ Mapped marks sum ({grossMarks}) is less than requested exam total ({maxObtainMarks}). Include more questions.
                    </div>
                  )}
                </div>
              </div>

              {/* CO distribution dashboard */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">CO Marks Distribution</h3>
                <div className="space-y-3.5">
                  {cos.map((co) => {
                    const coMarks = coDistribution[co.id]?.marks || 0;
                    const pct = grossMarks > 0 ? (coMarks / grossMarks) * 100 : 0;
                    return (
                      <div key={co.id} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-slate-300">{co.code}</span>
                          <span className="text-slate-400 font-mono">{coMarks} M ({pct.toFixed(0)}%)</span>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-slate-900">
                          <div
                            className="bg-emerald-500 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          ></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bloom levels distribution */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Cognitive Bloom Levels</h3>
                <div className="space-y-3.5">
                  {Object.entries(bloomDistribution).map(([level, marks]) => {
                    const pct = grossMarks > 0 ? (marks / grossMarks) * 100 : 0;
                    return (
                      <div key={level} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-slate-300 uppercase font-mono">{level}</span>
                          <span className="text-slate-400 font-mono">{marks} M ({pct.toFixed(0)}%)</span>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-slate-900">
                          <div
                            className="bg-cyan-500 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          ></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* AI CO-PILOT MODE */}
        {mode === "copilot" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 no-print">
            {/* Column 1: AI Smart Tagger */}
            <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>🎯</span> AI Smart Tagger & Parser
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Upload an exam paper (PDF or TXT) or paste its text. The AI will parse it into individual questions and auto-tag them with the correct Course Outcome (CO) and Bloom's level.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1.5">Paste Exam Paper Text</label>
                  <textarea
                    value={pastedPaperText}
                    onChange={(e) => setPastedPaperText(e.target.value)}
                    placeholder="e.g.
Part A:
1. Define a CPU registers. (2 Marks)
2. Explain thread states. (5 Marks)
..."
                    rows={5}
                    className="w-full px-4.5 py-3 rounded-2xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none resize-none leading-relaxed"
                  />
                </div>

                <div className="border border-dashed border-slate-800/80 rounded-2xl p-6 text-center hover:border-emerald-500/40 transition-all bg-slate-950/20">
                  <label className="cursor-pointer block">
                    <span className="text-3xl block mb-2">📁</span>
                    <span className="text-xs font-bold text-slate-300 block">Upload Exam Paper (PDF / TXT / MD)</span>
                    <span className="text-[10px] text-slate-500 block mt-1">Maximum size 5MB</span>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      onChange={(e) => setUploadedPaperFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                  {uploadedPaperFile && (
                    <div className="mt-3.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-400 inline-flex items-center gap-2">
                      <span>📄</span> {uploadedPaperFile.name}
                      <button onClick={() => setUploadedPaperFile(null)} className="text-rose-400 font-bold hover:text-rose-300">×</button>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleSmartTag}
                  disabled={taggingLoading || (!pastedPaperText && !uploadedPaperFile)}
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
                >
                  {taggingLoading ? "Analyzing & Tagging..." : "🤖 Analyze & Auto-Tag Paper"}
                </button>
              </div>

              {parsedQuestions.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-slate-850">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Parsed Questions ({parsedQuestions.length})</h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => applyParsedQuestions(false)}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 transition-all"
                      >
                        Append to Paper
                      </button>
                      <button
                        onClick={() => applyParsedQuestions(true)}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-600 text-white hover:bg-emerald-500 transition-all"
                      >
                        Replace Paper Questions
                      </button>
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto border border-slate-850 rounded-xl divide-y divide-slate-850">
                    {parsedQuestions.map((pq, idx) => (
                      <div key={idx} className="p-3 bg-slate-950/40 text-xs flex justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-white">{pq.number}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                              {pq.max_marks} marks
                            </span>
                          </div>
                          <p className="text-slate-300 font-serif">{pq.text}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 text-[10px] font-mono block mb-1">
                            {pq.co_code}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[10px] font-mono block">
                            {pq.bloom.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Column 2: AI Question Generator */}
            <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>✨</span> AI Question Generator
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Specify the Course Outcome, target cognitive complexity (Bloom's level), and difficulty. The AI will generate aligned MCQs, short answers, or case studies.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Target CO</label>
                  <select
                    value={selectedCoIdGen}
                    onChange={(e) => setSelectedCoIdGen(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    {cos.map((co) => (
                      <option key={co.id} value={co.id}>
                        {co.code} - {co.statement?.slice(0, 30)}...
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Bloom Level</label>
                  <select
                    value={selectedBloomGen}
                    onChange={(e) => setSelectedBloomGen(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono uppercase"
                  >
                    <option value="k1">K1 - Remember</option>
                    <option value="k2">K2 - Understand</option>
                    <option value="k3">K3 - Apply</option>
                    <option value="k4">K4 - Analyze</option>
                    <option value="k5">K5 - Evaluate</option>
                    <option value="k6">K6 - Create</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Question Type</label>
                  <select
                    value={selectedTypeGen}
                    onChange={(e) => setSelectedTypeGen(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="mcq">Multiple Choice Questions (MCQ)</option>
                    <option value="short">Short Answer Questions</option>
                    <option value="case_study">Practical Case Study</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Difficulty</label>
                  <select
                    value={selectedDifficultyGen}
                    onChange={(e) => setSelectedDifficultyGen(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>

              <button
                onClick={handleGenerateQuestions}
                disabled={generatingLoading}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
              >
                {generatingLoading ? "Generating Questions..." : "✨ Generate Aligned Questions"}
              </button>

              {generatedQuestions.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-slate-850">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Generated Questions</h3>
                  
                  <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
                    {generatedQuestions.map((gq, idx) => (
                      <div key={idx} className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-3 text-xs relative group">
                        <div className="flex justify-between items-start gap-4">
                          <div className="flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 text-[10px] font-mono">
                              {gq.bloom.toUpperCase()}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-905 border border-slate-800 text-[10px] text-slate-400">
                              {gq.max_marks} marks
                            </span>
                          </div>
                          <button
                            onClick={() => addGeneratedQuestion(gq)}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold shadow-md hover:bg-emerald-500 transition-all"
                          >
                            + Add to Paper
                          </button>
                        </div>

                        <div className="font-serif leading-relaxed text-slate-200">
                          {gq.text}
                        </div>

                        {gq.mcq && (
                          <div className="space-y-2 pl-2 border-l border-slate-800">
                            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 font-mono">
                              {gq.mcq.options.map((opt: string, oidx: number) => (
                                <div key={oidx}>
                                  <strong>{String.fromCharCode(65 + oidx)}.</strong> {opt}
                                </div>
                              ))}
                            </div>
                            <div className="text-[10px] text-emerald-400 font-bold bg-emerald-500/5 p-2 rounded-lg border border-emerald-500/10">
                              Correct Answer: Option {gq.mcq.correct_choice} | Explanation: {gq.mcq.explanation}
                            </div>
                          </div>
                        )}

                        {gq.short && (
                          <div className="space-y-2 pl-2 border-l border-slate-800 text-[11px] text-slate-400">
                            <div><strong>Model Answer:</strong> {gq.short.model_answer}</div>
                            <div><strong>Grading Criteria:</strong> {gq.short.grading_criteria}</div>
                          </div>
                        )}

                        {gq.case_study && (
                          <div className="space-y-2 pl-2 border-l border-slate-800 text-[11px]">
                            <strong className="text-slate-300">Case Study Questions:</strong>
                            {gq.case_study.questions.map((csq: string, cIdx: number) => (
                              <div key={cIdx} className="space-y-1 text-slate-400">
                                <div>Q{cIdx+1}: {csq}</div>
                                <div className="text-slate-500 italic pl-2">Model Answer: {gq.case_study?.model_answers[cIdx]}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PRINT PREVIEW / PRINT PREVIEW MODE */}
        {mode === "preview" && (
          <div className="space-y-8">
            
            {/* Quick Print bar */}
            <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex justify-between items-center no-print bg-slate-900/60">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                💡 Tip: Use <strong>Ctrl + P</strong> or click the button to print this exam paper cleanly to PDF or paper.
              </span>
              <button
                onClick={() => window.print()}
                className="px-4.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all flex items-center gap-1.5"
              >
                🖨️ Print / Save to PDF
              </button>
            </div>

            {/* Main printable paper sheet */}
            <div className="bg-white text-black p-8 md:p-12 rounded-2xl shadow-2xl space-y-6 max-w-4xl mx-auto print-paper-page font-serif border border-slate-300">
              
              {/* Institution Header */}
              <div className="text-center space-y-1.5 pb-4 print-double-border border-b-4 border-black">
                <h2 className="text-lg md:text-xl font-bold tracking-wide uppercase leading-tight font-serif">
                  {collegeName}
                </h2>
                <p className="text-[10px] md:text-xs italic font-serif opacity-80">
                  {affiliationText}
                </p>
                <h3 className="text-xs md:text-sm font-bold uppercase tracking-wider font-serif">
                  {departmentName}
                </h3>
                <h4 className="text-sm md:text-base font-extrabold uppercase font-serif mt-2 underline">
                  {examName} - March 2026
                </h4>
              </div>

              {/* Course specs metadata table */}
              <div className="grid grid-cols-2 gap-4 text-xs font-serif leading-relaxed border-b border-black pb-4">
                <div>
                  <p><strong>Course Code & Name:</strong> {course?.code} — {course?.title}</p>
                  <p><strong>Semester / Program:</strong> Sem {course?.semester} / {course?.regulation_code || "B.Sc CS (R24)"}</p>
                </div>
                <div className="text-right">
                  <p><strong>Duration:</strong> {duration}</p>
                  <p><strong>Maximum Marks:</strong> {maxObtainMarks} Marks</p>
                </div>
              </div>

              {/* Instructions block */}
              {instructions && (
                <div className="text-[11px] font-serif italic border-b border-black pb-3 leading-normal">
                  <strong>Instructions:</strong> {instructions}
                </div>
              )}

              {/* Render Sections and questions */}
              {Object.keys(sectionsMap).length === 0 ? (
                <p className="text-center italic py-8">No questions loaded on this paper.</p>
              ) : (
                <div className="space-y-6">
                  {Object.keys(sectionsMap).sort().map((sectionName) => {
                    const secQs = sectionsMap[sectionName];
                    
                    // Group choice questions (questions having the same choice_group)
                    const renderedGroups: string[] = [];

                    return (
                      <div key={sectionName} className="space-y-4">
                        {/* Section Header */}
                        <div className="text-center font-bold font-serif underline uppercase text-sm mt-4">
                          {sectionName}
                        </div>

                        {/* Questions list */}
                        <div className="space-y-4">
                          {secQs.map((q, qIdx) => {
                            // If it belongs to a choice group, we render choices differently
                            if (q.choice_group) {
                              if (renderedGroups.includes(q.choice_group)) {
                                return null; // already handled by group leader
                              }
                              renderedGroups.push(q.choice_group);

                              // Find all questions in the same group
                              const groupQs = secQs.filter((item) => item.choice_group === q.choice_group);
                              
                              return (
                                <div key={q.choice_group} className="space-y-3 font-serif">
                                  {groupQs.map((gq, gqIdx) => (
                                    <div key={gq.number} className="space-y-2">
                                      {gqIdx > 0 && (
                                        <div className="text-center font-bold text-xs italic font-serif py-1">
                                          (OR)
                                        </div>
                                      )}
                                      <div className="flex justify-between items-start gap-4 text-xs font-serif pl-4">
                                        <div className="flex-1 font-serif leading-relaxed">
                                          <span className="font-bold mr-2">{gq.number}.</span>
                                          {gq.text}
                                          <span className="text-[10px] opacity-75 font-mono ml-2">
                                            ({cos.find((c) => c.id === gq.co_id)?.code || `CO${gq.co_id}`}, {gq.bloom.toUpperCase()})
                                          </span>
                                        </div>
                                        <div className="font-bold shrink-0 w-8 text-right font-serif">
                                          [{gq.max_marks}]
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
                            }

                            // Normal standalone question
                            return (
                              <div key={q.number} className="flex justify-between items-start gap-4 text-xs font-serif pl-4">
                                <div className="flex-1 font-serif leading-relaxed">
                                  <span className="font-bold mr-2">{q.number}.</span>
                                  {q.text}
                                  <span className="text-[10px] opacity-75 font-mono ml-2">
                                    ({cos.find((c) => c.id === q.co_id)?.code || `CO${q.co_id}`}, {q.bloom.toUpperCase()})
                                  </span>
                                </div>
                                <div className="font-bold shrink-0 w-8 text-right font-serif">
                                  [{q.max_marks}]
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* OBE blueprint audit details printed at bottom for audit reference, but clean for printing */}
            <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4 max-w-4xl mx-auto no-print">
              <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">OBE Audit Report Summary (Syllabus Mapping Audit)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-300">
                
                {/* CO Mapped stats */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-850 space-y-2">
                  <h4 className="font-bold text-slate-200">Course Outcome Balance</h4>
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-left text-slate-500 font-bold">
                        <th className="py-1">CO Code</th>
                        <th className="py-1">Marks Allotted</th>
                        <th className="py-1 text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {cos.map((co) => {
                        const marks = coDistribution[co.id]?.marks || 0;
                        const pct = grossMarks > 0 ? (marks / grossMarks) * 100 : 0;
                        return (
                          <tr key={co.id}>
                            <td className="py-1">{co.code}</td>
                            <td className="py-1">{marks} M</td>
                            <td className="py-1 text-right">{pct.toFixed(0)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Bloom levels mapped */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-850 space-y-2">
                  <h4 className="font-bold text-slate-200">Cognitive Level (Bloom's) Balance</h4>
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-left text-slate-500 font-bold">
                        <th className="py-1">Bloom Level</th>
                        <th className="py-1">Marks Allotted</th>
                        <th className="py-1 text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {Object.entries(bloomDistribution).map(([level, marks]) => {
                        const pct = grossMarks > 0 ? (marks / grossMarks) * 100 : 0;
                        return (
                          <tr key={level}>
                            <td className="py-1 uppercase font-mono">{level}</td>
                            <td className="py-1">{marks} M</td>
                            <td className="py-1 text-right">{pct.toFixed(0)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
