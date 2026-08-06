"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Course = {
  id: number;
  code: string;
  title: string;
  regulation_id: number;
};

type Regulation = {
  id: number;
  code: string;
};

type CO = {
  id: number;
  code: string;
  statement: string;
};

type CriterionIn = {
  name: string;
  description: string;
  max_marks: number;
  co_id: number;
  bloom: string;
};

type RubricOut = {
  id: number;
  name: string;
  description: string | null;
  criteria: {
    id: number;
    name: string;
    description: string | null;
    max_marks: number;
    co_id: number;
    bloom: string;
  }[];
};

export default function RubricsCatalogPage() {
  const [rubrics, setRubrics] = useState<RubricOut[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");
  const [courseCos, setCourseCos] = useState<CO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  
  // Criteria Builder State
  const [criteria, setCriteria] = useState<CriterionIn[]>([]);
  const [critName, setCritName] = useState("");
  const [critDesc, setCritDesc] = useState("");
  const [critMaxMarks, setCritMaxMarks] = useState<number | "">("");
  const [critCoId, setCritCoId] = useState<number | "">("");
  const [critBloom, setCritBloom] = useState("k3");

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const list = await api.listRubrics().catch(() => []);
      setRubrics(list);

      // Load all courses to help with CO mapping
      const regs = await api.listRegulations().catch(() => []);
      if (regs.length > 0) {
        const cLists = await Promise.all(
          regs.map((r: Regulation) => api.listCourses(r.id).catch(() => []))
        );
        setCourses(cLists.flat());
      }
    } catch (e: any) {
      setError("Failed to load catalog data.");
    } finally {
      setLoading(false);
    }
  }

  // Load COs when a course is chosen in the creation modal
  useEffect(() => {
    if (selectedCourseId) {
      api.listCos(Number(selectedCourseId))
        .then((data) => {
          setCourseCos(data);
          if (data.length > 0) setCritCoId(data[0].id);
        })
        .catch(() => setCourseCos([]));
    } else {
      setCourseCos([]);
    }
  }, [selectedCourseId]);

  function handleAddCriterion() {
    if (!critName || !critMaxMarks || !critCoId) {
      alert("Please fill in Criterion Name, Max Marks, and select a Mapped CO.");
      return;
    }
    const newCrit: CriterionIn = {
      name: critName.trim(),
      description: critDesc.trim(),
      max_marks: Number(critMaxMarks),
      co_id: Number(critCoId),
      bloom: critBloom,
    };
    setCriteria((prev) => [...prev, newCrit]);
    setCritName("");
    setCritDesc("");
    setCritMaxMarks("");
  }

  function handleRemoveCriterion(index: number) {
    setCriteria((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name) return;
    if (criteria.length === 0) {
      alert("Please add at least one criterion row to your rubric.");
      return;
    }

    try {
      await api.createRubric({
        name: name.trim(),
        description: description.trim() || undefined,
        criteria,
      });
      setSuccess("Rubric template created successfully!");
      setName("");
      setDescription("");
      setCriteria([]);
      setSelectedCourseId("");
      setIsModalOpen(false);
      loadAll();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to save rubric.");
    }
  }

  async function handleDeleteRubric(id: number) {
    if (!confirm("Are you sure you want to delete this rubric template?")) return;
    try {
      await api.deleteRubric(id);
      setSuccess("Rubric template deleted!");
      loadAll();
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      alert("Failed to delete rubric.");
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Floating Toast Notifications */}
        {success && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span>{success}</span>
          </div>
        )}

        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-pink-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg">
              📋
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">Rubrics Evaluation Templates</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Create and manage criteria matrices for grading internships, seminars, laboratory tasks, and projects.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all shrink-0 cursor-pointer"
          >
            + Create Rubric Template
          </button>
        </header>

        {/* Rubrics Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : rubrics.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mx-auto">
              📋
            </div>
            <h3 className="text-lg font-bold text-white">No Rubrics Defined</h3>
            <p className="text-xs text-slate-400">
              Create a reusable rubric template to evaluate students on co-curricular, project, or seminar criteria.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white shadow-md cursor-pointer"
            >
              + Create Rubric Template
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rubrics.map((r) => {
              const totalMarks = r.criteria.reduce((a, b) => a + b.max_marks, 0);
              return (
                <div key={r.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-full uppercase">
                        Template
                      </span>
                      <button
                        onClick={() => handleDeleteRubric(r.id)}
                        className="text-xs font-semibold text-rose-400 hover:text-rose-300 opacity-60 group-hover:opacity-100 transition-opacity"
                      >
                        Delete 🗑️
                      </button>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-purple-300 transition-colors">
                      {r.name}
                    </h3>
                    {r.description && <p className="text-xs text-slate-400 line-clamp-2">{r.description}</p>}
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Total Weight:</span>
                      <span className="font-mono font-bold text-white">{totalMarks} marks</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Evaluation Criteria:</span>
                      <span className="font-mono font-bold text-white">{r.criteria.length} rows</span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1.5">
                      {r.criteria.map((crit) => (
                        <span
                          key={crit.id}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[9px] font-mono text-slate-300"
                        >
                          {crit.name} ({crit.max_marks}m)
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Create Rubric */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Rubric Template</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold cursor-pointer">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Rubric Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Capstone Project Presentation"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Description</label>
                    <input
                      type="text"
                      placeholder="e.g. 3-tier presentation and layout criteria"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Criteria Builder Block */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-850 pb-2">
                    <span className="text-xs font-bold text-purple-400">Criteria Builder Rows</span>
                    <span className="text-[10px] text-slate-500 font-mono">Add rows then hit save</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Criterion Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Presentation Skills"
                        value={critName}
                        onChange={(e) => setCritName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Max Marks</label>
                      <input
                        type="number"
                        min={1}
                        placeholder="e.g. 20"
                        value={critMaxMarks}
                        onChange={(e) => setCritMaxMarks(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Bloom level</label>
                      <select
                        value={critBloom}
                        onChange={(e) => setCritBloom(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none"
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
                      <button
                        type="button"
                        onClick={handleAddCriterion}
                        className="w-full py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-850 text-purple-400 hover:text-white transition-all cursor-pointer"
                      >
                        + Row
                      </button>
                    </div>
                  </div>

                  {/* CO Map Selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1.5 items-end">
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1.5">
                        Select Course to pull outcomes (COs)
                      </label>
                      <select
                        value={selectedCourseId}
                        onChange={(e) => setSelectedCourseId(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none"
                      >
                        <option value="">-- Choose Course --</option>
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}: {c.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedCourseId && (
                      <div>
                        <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1.5">
                          Map Criterion to CO
                        </label>
                        <select
                          value={critCoId}
                          onChange={(e) => setCritCoId(Number(e.target.value))}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none"
                        >
                          {courseCos.map((co) => (
                            <option key={co.id} value={co.id}>
                              {co.code}: {co.statement.substring(0, 50)}...
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Added Rows Listing */}
                  {criteria.length > 0 && (
                    <div className="pt-4 border-t border-slate-850 space-y-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Criteria Rows Added:</p>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {criteria.map((crit, idx) => {
                          return (
                            <div key={idx} className="p-3.5 rounded-xl bg-slate-900 border border-slate-850 flex items-center justify-between text-xs">
                              <div>
                                <div className="flex items-center gap-2">
                                  <strong className="text-white">{crit.name}</strong>
                                  <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 text-[9px] border border-purple-500/20 font-bold uppercase">
                                    {crit.bloom.toUpperCase()}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[9px] border border-slate-700">
                                    {crit.max_marks} marks
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveCriterion(idx)}
                                className="text-[10px] text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setCriteria([]);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-500 shadow-md cursor-pointer"
                  >
                    Save Rubric Template
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
