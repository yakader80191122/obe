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

type PerformanceLevel = {
  level: number;
  title: string;
  percentage: number;
  description: string;
};

type CriterionIn = {
  name: string;
  description: string;
  max_marks: number;
  co_id: number;
  bloom: string;
  performance_levels?: PerformanceLevel[];
};

type RubricOut = {
  id: number;
  name: string;
  description: string | null;
  component_type: string | null;
  criteria: {
    id: number;
    name: string;
    description: string | null;
    max_marks: number;
    co_id: number;
    bloom: string;
    performance_levels?: PerformanceLevel[] | null;
  }[];
};

type DefaultTemplate = {
  component_type: string;
  name: string;
  description: string;
  criteria: {
    name: string;
    description: string;
    max_marks: number;
    bloom: string;
    performance_levels: PerformanceLevel[];
  }[];
};

const COMPONENT_TABS = [
  { key: "all", label: "All Types", icon: "📋" },
  { key: "lab", label: "Labs & Practicals", icon: "🔬" },
  { key: "project", label: "Design Projects", icon: "🛠️" },
  { key: "seminar", label: "Seminars", icon: "🎤" },
  { key: "internship", label: "Internships", icon: "🏢" },
  { key: "viva", label: "Viva-Voce", icon: "🗣️" },
];

export default function RubricsCatalogPage() {
  const [rubrics, setRubrics] = useState<RubricOut[]>([]);
  const [defaultTemplates, setDefaultTemplates] = useState<DefaultTemplate[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeTab, setActiveTab] = useState("all");
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");
  const [courseCos, setCourseCos] = useState<CO[]>([]);
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState("");

  // Create Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [componentType, setComponentType] = useState("lab");

  // Quick Template Modal State
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [selectedTemplateType, setSelectedTemplateType] = useState("lab");
  const [templateCourseId, setTemplateCourseId] = useState<number | "">("");
  const [templateCustomName, setTemplateCustomName] = useState("");
  const [instantiating, setInstantiating] = useState(false);

  // Criteria Builder State
  const [criteria, setCriteria] = useState<CriterionIn[]>([]);
  const [critName, setCritName] = useState("");
  const [critDesc, setCritDesc] = useState("");
  const [critMaxMarks, setCritMaxMarks] = useState<number | "">(25);
  const [critCoId, setCritCoId] = useState<number | "">("");
  const [critBloom, setCritBloom] = useState("k3");
  const [showDescriptors, setShowDescriptors] = useState(false);
  const [critL4, setCritL4] = useState("Demonstrates exemplary mastery; fulfills all advanced technical benchmarks.");
  const [critL3, setCritL3] = useState("Meets expected outcomes; sound methodology with minor non-critical gaps.");
  const [critL2, setCritL2] = useState("Partial comprehension; incomplete methodology; requires faculty guidance.");
  const [critL1, setCritL1] = useState("Lacks basic technical understanding; erroneous execution or incomplete work.");

  useEffect(() => {
    loadAll();
  }, [activeTab]);

  async function loadAll() {
    setLoading(true);
    try {
      const typeFilter = activeTab === "all" ? undefined : activeTab;
      const [list, defaults, regs] = await Promise.all([
        api.listRubrics(typeFilter).catch(() => []),
        api.getDefaultRubricTemplates().catch(() => []),
        api.listRegulations().catch(() => []),
      ]);
      setRubrics(list);
      setDefaultTemplates(defaults);

      if (regs.length > 0) {
        const cLists = await Promise.all(
          regs.map((r: Regulation) => api.listCourses(r.id).catch(() => []))
        );
        const flatCourses = cLists.flat();
        setCourses(flatCourses);
        if (flatCourses.length > 0 && !templateCourseId) {
          setTemplateCourseId(flatCourses[0].id);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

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
    const perfLevels: PerformanceLevel[] = [
      { level: 4, title: "Exemplary", percentage: 100.0, description: critL4 },
      { level: 3, title: "Proficient", percentage: 75.0, description: critL3 },
      { level: 2, title: "Developing", percentage: 50.0, description: critL2 },
      { level: 1, title: "Novice", percentage: 25.0, description: critL1 },
    ];

    const newCrit: CriterionIn = {
      name: critName.trim(),
      description: critDesc.trim(),
      max_marks: Number(critMaxMarks),
      co_id: Number(critCoId),
      bloom: critBloom,
      performance_levels: perfLevels,
    };
    setCriteria((prev) => [...prev, newCrit]);
    setCritName("");
    setCritDesc("");
    setCritMaxMarks(25);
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
        component_type: componentType,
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

  async function handleInstantiateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!templateCourseId) {
      alert("Please select a target course to instantiate the rubric.");
      return;
    }
    setInstantiating(true);
    try {
      await api.instantiateRubricTemplate({
        component_type: selectedTemplateType,
        course_id: Number(templateCourseId),
        custom_name: templateCustomName.trim() || undefined,
      });
      setSuccess(`✓ Ready-to-use ${selectedTemplateType.toUpperCase()} rubric instantiated and bound to course COs!`);
      setIsTemplateModalOpen(false);
      setTemplateCustomName("");
      loadAll();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to instantiate template");
    } finally {
      setInstantiating(false);
    }
  }

  async function handleDeleteRubric(id: number) {
    if (!confirm("Are you sure you want to delete this rubric template?")) return;
    try {
      await api.deleteRubric(id);
      setSuccess("Rubric template deleted!");
      loadAll();
      setTimeout(() => setSuccess(""), 3000);
    } catch {
      alert("Failed to delete rubric.");
    }
  }

  const activeTemplate = defaultTemplates.find((t) => t.component_type === selectedTemplateType);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Floating Toast Notification */}
        {success && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span>{success}</span>
          </div>
        )}

        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              📋
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Rubric Evaluation Engine</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  Feature 7 • Assessment Design
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Criteria-based scoring grids for non-written components (Labs, Design Projects, Seminars, Internships, Viva). Feeds directly into attainment math.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setIsTemplateModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 border border-purple-500/30 hover:border-purple-500 text-purple-300 hover:text-white shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>⚡ 1-Click Starter Templates</span>
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all shrink-0 cursor-pointer"
            >
              + Create Custom Rubric
            </button>
          </div>
        </header>

        {/* Non-Written Component Filter Tabs */}
        <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl glass-panel border border-slate-800">
          {COMPONENT_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  isActive
                    ? "bg-purple-600 text-white shadow-lg shadow-purple-600/20"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Rubrics Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : rubrics.length === 0 ? (
          <div className="glass-panel p-10 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mx-auto">
              📋
            </div>
            <h3 className="text-lg font-bold text-white">No Rubrics Found</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Use the 1-Click Starter Templates to quickly generate NBA/NAAC compliant scoring grids for Labs, Projects, Seminars, Internships, or Viva Voce.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setIsTemplateModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white shadow-md cursor-pointer hover:bg-purple-500"
              >
                ⚡ Use Pre-Built Template
              </button>
              <button
                onClick={() => setIsModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                Create Custom
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rubrics.map((r) => {
              const totalMarks = r.criteria.reduce((a, b) => a + b.max_marks, 0);
              const compBadge = COMPONENT_TABS.find((t) => t.key === r.component_type) || {
                label: r.component_type || "General",
                icon: "📋",
              };
              return (
                <div key={r.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group hover:border-purple-500/40 transition-all">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-purple-300 bg-purple-500/15 border border-purple-500/30 px-2.5 py-1 rounded-full uppercase flex items-center gap-1.5">
                        <span>{compBadge.icon}</span>
                        <span>{compBadge.label}</span>
                      </span>
                      <button
                        onClick={() => handleDeleteRubric(r.id)}
                        className="text-xs font-semibold text-rose-400 hover:text-rose-300 opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="Delete Rubric"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-purple-300 transition-colors">
                      {r.name}
                    </h3>
                    {r.description && <p className="text-xs text-slate-400 line-clamp-2">{r.description}</p>}
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Total Scale:</span>
                      <span className="font-mono font-bold text-white">{totalMarks} marks</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Evaluation Criteria:</span>
                      <span className="font-mono font-bold text-purple-400">{r.criteria.length} dimensions</span>
                    </div>

                    <div className="space-y-1.5 pt-1.5">
                      {r.criteria.slice(0, 3).map((crit) => (
                        <div
                          key={crit.id}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-[11px]"
                        >
                          <span className="text-slate-300 font-medium truncate max-w-[170px]">{crit.name}</span>
                          <span className="font-mono font-bold text-purple-400 shrink-0">{crit.max_marks}m</span>
                        </div>
                      ))}
                      {r.criteria.length > 3 && (
                        <span className="text-[10px] text-slate-500 font-mono block text-center pt-1">
                          + {r.criteria.length - 3} more criteria
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: 1-Click Starter Template */}
        {isTemplateModalOpen && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚡</span>
                  <h3 className="text-base font-bold text-white">1-Click Starter Rubric Template</h3>
                </div>
                <button
                  onClick={() => setIsTemplateModalOpen(false)}
                  className="text-slate-400 hover:text-white font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleInstantiateTemplate} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">Select Evaluation Component</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {COMPONENT_TABS.filter((t) => t.key !== "all").map((t) => (
                      <button
                        type="button"
                        key={t.key}
                        onClick={() => setSelectedTemplateType(t.key)}
                        className={`p-3 rounded-2xl border text-left text-xs font-bold transition-all cursor-pointer flex flex-col gap-1 ${
                          selectedTemplateType === t.key
                            ? "bg-purple-600/20 border-purple-500 text-white"
                            : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <span className="text-lg">{t.icon}</span>
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {activeTemplate && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-purple-400">{activeTemplate.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {activeTemplate.criteria.length} Criteria • {activeTemplate.criteria.reduce((a, b) => a + b.max_marks, 0)}m Total
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{activeTemplate.description}</p>
                    <div className="space-y-2 pt-2 border-t border-slate-850">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Criteria & 4-Level Scale Included:</p>
                      {activeTemplate.criteria.map((c, i) => (
                        <div key={i} className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-xs flex justify-between items-center">
                          <span className="text-slate-200">{c.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-mono font-bold">
                              {c.bloom.toUpperCase()}
                            </span>
                            <span className="text-slate-400 font-mono font-bold text-[11px]">{c.max_marks}m</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Target Course to Bind Outcomes</label>
                    <select
                      required
                      value={templateCourseId}
                      onChange={(e) => setTemplateCourseId(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}: {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Custom Rubric Name (Optional)</label>
                    <input
                      type="text"
                      placeholder={activeTemplate ? activeTemplate.name : "e.g. Lab Experiment Evaluation"}
                      value={templateCustomName}
                      onChange={(e) => setTemplateCustomName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                    >
                    </input>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsTemplateModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-850 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={instantiating}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-500 shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {instantiating ? "Instantiating..." : "⚡ Instantiate for Course"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Custom Rubric Creator */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-3xl w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Custom Rubric Template</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold cursor-pointer">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Component Type</label>
                    <select
                      value={componentType}
                      onChange={(e) => setComponentType(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    >
                      <option value="lab">🔬 Laboratory / Practical</option>
                      <option value="project">🛠️ Design / Capstone Project</option>
                      <option value="seminar">🎤 Technical Seminar</option>
                      <option value="internship">🏢 Industrial Internship</option>
                      <option value="viva">🗣️ Comprehensive Viva-Voce</option>
                      <option value="general">📋 General Criteria Grid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Rubric Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Design Project Review 1"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Description (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Milestone 1 objective grading"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Criteria Builder */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-850 pb-2">
                    <span className="text-xs font-bold text-purple-400">Add Evaluation Criteria</span>
                    <button
                      type="button"
                      onClick={() => setShowDescriptors(!showDescriptors)}
                      className="text-[11px] font-bold text-purple-400 hover:text-purple-300 underline cursor-pointer"
                    >
                      {showDescriptors ? "▲ Hide Performance Descriptors" : "▼ Custom 4-Tier Descriptors"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Criterion Name</label>
                      <input
                        type="text"
                        placeholder="e.g. System Implementation Quality"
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
                        placeholder="e.g. 25"
                        value={critMaxMarks}
                        onChange={(e) => setCritMaxMarks(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">Bloom Level</label>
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
                        className="w-full py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all cursor-pointer"
                      >
                        + Add Criterion
                      </button>
                    </div>
                  </div>

                  {/* Course & CO Mapping */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 items-end">
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">
                        1. Select Course to Load COs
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
                        <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">
                          2. Map Criterion to Course Outcome (CO)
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

                  {/* 4-Tier Performance Descriptors Editor */}
                  {showDescriptors && (
                    <div className="pt-3 border-t border-slate-850 space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Custom Performance Level Descriptors:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-emerald-400">Level 4: Exemplary (100%)</label>
                          <textarea
                            rows={2}
                            value={critL4}
                            onChange={(e) => setCritL4(e.target.value)}
                            className="w-full p-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-blue-400">Level 3: Proficient (75%)</label>
                          <textarea
                            rows={2}
                            value={critL3}
                            onChange={(e) => setCritL3(e.target.value)}
                            className="w-full p-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-amber-400">Level 2: Developing (50%)</label>
                          <textarea
                            rows={2}
                            value={critL2}
                            onChange={(e) => setCritL2(e.target.value)}
                            className="w-full p-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-rose-400">Level 1: Novice (25%)</label>
                          <textarea
                            rows={2}
                            value={critL1}
                            onChange={(e) => setCritL1(e.target.value)}
                            className="w-full p-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Criteria Added List */}
                  {criteria.length > 0 && (
                    <div className="pt-4 border-t border-slate-850 space-y-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Criteria Configured ({criteria.length}):
                      </p>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {criteria.map((c, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-slate-900 border border-slate-850 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <strong className="text-white">{c.name}</strong>
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-bold uppercase">
                                {c.bloom.toUpperCase()}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                                {c.max_marks} marks
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveCriterion(idx)}
                              className="text-rose-400 hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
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
