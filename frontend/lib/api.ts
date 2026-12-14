const CONFIGURED_API_URL = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
const TOKEN_STORAGE_KEY = "campuspulse_session_token";

export function getApiBase(): string {
  // If an explicit non-localhost live API URL (or /api-proxy) is configured, use it directly
  if (CONFIGURED_API_URL && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(CONFIGURED_API_URL)) {
    return CONFIGURED_API_URL;
  }

  // Runtime environment detection in browser: works for localhost, 127.0.0.1, LAN IPs, and live domains
  if (typeof window !== "undefined") {
    const { hostname } = window.location;
    const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1";
    const isPrivateLan =
      /^192\.168\.\d+\.\d+$/.test(hostname) ||
      /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname);

    if (isLocalHost || isPrivateLan) {
      return `http://${hostname}:8000`;
    }

    // On any live domain or public IP without an explicit NEXT_PUBLIC_API_URL, route via Next.js /api-proxy
    return "/api-proxy";
  }

  return CONFIGURED_API_URL || "http://localhost:8000";
}

export function getAuthHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  if (typeof window !== "undefined") {
    try {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch { }
  }
  return headers;
}

export async function apiFetchRaw(path: string, init?: RequestInit): Promise<Response> {
  const url = path.startsWith("http") ? path : `${getApiBase()}${path}`;
  return fetch(url, {
    credentials: "include",
    ...init,
    headers: getAuthHeaders(init?.headers),
  });
}

async function req(path: string, init?: RequestInit) {
  const res = await apiFetchRaw(path, init);
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/login")) {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch { }
    window.location.href = "/login";
  }
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const d = await res.json();
      if (d.detail) msg = typeof d.detail === "string" ? d.detail : JSON.stringify(d.detail);
    } catch (e) { }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  const data = await res.json();
  if (typeof window !== "undefined") {
    try {
      if (path === "/auth/login" && data?.access_token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
      } else if (path === "/auth/logout") {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch { }
  }
  return data;
}

async function downloadFile(path: string, defaultFilename: string) {
  const res = await apiFetchRaw(path);
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const d = await res.json();
      if (d.detail) msg = typeof d.detail === "string" ? d.detail : JSON.stringify(d.detail);
    } catch (e) { }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

export const api = {
  downloadPath: (path: string, defaultFilename: string) => downloadFile(path, defaultFilename),
  login: (email: string, password: string) =>
    req("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  logout: () => req("/auth/logout", { method: "POST" }),
  me: () => req("/auth/me"),
  forgotPassword: (email: string) =>
    req("/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, new_password: string) =>
    req("/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password }),
    }),
  updateCollege: (collegeId: number, data: { name?: string; code?: string; logo_url?: string; primary_color?: string; vision?: string; mission?: string }) =>
    req(`/colleges/${collegeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listDepartments: (page = 1, limit = 100) => req(`/org/departments?page=${page}&limit=${limit}`),
  listPeos: (regId: number) => req(`/regulations/${regId}/peos`),
  createPeo: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/peos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
  updatePeo: (regId: number, peoId: number, body: { code?: string; statement?: string }) =>
    req(`/regulations/${regId}/peos/${peoId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePeo: (regId: number, peoId: number) =>
    req(`/regulations/${regId}/peos/${peoId}`, { method: "DELETE" }),
  loadPeoTemplate: (regId: number, level?: string, stream?: string) =>
    req(`/regulations/${regId}/peos/template`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, stream }),
    }),
  generatePeosAi: (regId: number, body?: { stream?: string; guidance?: string }) =>
    req(`/regulations/${regId}/peos/ai-generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    }),
  getRegulationMissions: (regId: number) => req(`/regulations/${regId}/missions`),
  getPeoMissionMap: (regId: number) => req(`/regulations/${regId}/peo-mission-map`),
  savePeoMissionWeight: (regId: number, peoId: number, missionCode: string, weight: number, rationale?: string) =>
    req(`/regulations/${regId}/peo-mission-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peo_id: peoId, mission_code: missionCode, weight, rationale }),
    }),
  deletePeoMissionWeight: (regId: number, peoId: number, missionCode: string) =>
    req(`/regulations/${regId}/peo-mission-map/${peoId}/${encodeURIComponent(missionCode)}`, { method: "DELETE" }),
  listPos: (regId: number) => req(`/regulations/${regId}/pos`),
  createPo: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/pos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
  updatePo: (regId: number, poId: number, body: { code?: string; statement?: string }) =>
    req(`/regulations/${regId}/pos/${poId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePo: (regId: number, poId: number) =>
    req(`/regulations/${regId}/pos/${poId}`, { method: "DELETE" }),
  loadPoTemplate: (regId: number, level?: string, stream?: string) =>
    req(`/regulations/${regId}/pos/template`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, stream }),
    }),
  generatePosAi: (regId: number, body?: { stream?: string; guidance?: string }) =>
    req(`/regulations/${regId}/pos/ai-generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    }),
  listPsos: (regId: number) => req(`/regulations/${regId}/psos`),
  createPso: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/psos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
  updatePso: (regId: number, psoId: number, body: { code?: string; statement?: string }) =>
    req(`/regulations/${regId}/psos/${psoId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePso: (regId: number, psoId: number) =>
    req(`/regulations/${regId}/psos/${psoId}`, { method: "DELETE" }),
  loadPsoTemplate: (regId: number, level?: string, stream?: string) =>
    req(`/regulations/${regId}/psos/template`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, stream }),
    }),
  generatePsosAi: (regId: number, body?: { stream?: string; guidance?: string }) =>
    req(`/regulations/${regId}/psos/ai-generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    }),
  listPoPeoMap: (regId: number) => req(`/regulations/${regId}/po-peo-map`),
  mapPoPeo: (regId: number, poId: number, peoId: number) =>
    req(`/regulations/${regId}/po-peo-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ po_id: poId, peo_id: peoId }),
    }),
  deletePoPeoMap: (regId: number, poId: number, peoId: number) =>
    req(`/regulations/${regId}/po-peo-map/${poId}/${peoId}`, { method: "DELETE" }),
  autoMapPoPeo: (regId: number) =>
    req(`/regulations/${regId}/po-peo-map/auto`, {
      method: "POST",
    }),
  aiAlignPoPeo: (regId: number) =>
    req(`/regulations/${regId}/po-peo-map/ai-align`, {
      method: "POST",
    }),
  listCourses: (regId: number) => req(`/regulations/${regId}/courses`),
  getCourse: (courseId: number) => req(`/courses/${courseId}`),
  createCourse: (regId: number, c: {
    code: string; title: string; credits: number; part: string; semester: number; syllabus?: string | null;
  }) =>
    req(`/regulations/${regId}/courses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
    }),
  updateCourse: (courseId: number, c: {
    title?: string; credits?: number; part?: string; semester?: number; syllabus?: string | null;
  }) =>
    req(`/courses/${courseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
    }),
  listCos: (courseId: number) => req(`/courses/${courseId}/cos`),
  createCo: (courseId: number, code: string, statement: string, bloom: string) =>
    req(`/courses/${courseId}/cos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement, bloom }),
    }),
  loadCoTemplate: (courseId: number, domain?: string) =>
    req(`/courses/${courseId}/cos/template`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain }),
    }),
  deleteCo: (courseId: number, coId: number) =>
    req(`/courses/${courseId}/cos/${coId}`, { method: "DELETE" }),
  generateCos: (courseId: number, syllabus: string) =>
    req(`/courses/${courseId}/co-generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syllabus }),
    }),
  refineCos: (courseId: number, statements: string[]) =>
    req(`/courses/${courseId}/co-refine`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statements }),
    }),
  getCoPoMap: (courseId: number) => req(`/courses/${courseId}/co-po-map`),
  setCoPoWeight: (courseId: number, coId: number, poId: number, weight: number) =>
    req(`/courses/${courseId}/co-po-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ co_id: coId, po_id: poId, weight }),
    }),
  clearCoPoWeight: (courseId: number, coId: number, poId: number) =>
    req(`/courses/${courseId}/co-po-map/${coId}/${poId}`, { method: "DELETE" }),
  getCoPsoMap: (courseId: number) => req(`/courses/${courseId}/co-pso-map`),
  setCoPsoWeight: (courseId: number, coId: number, psoId: number, weight: number) =>
    req(`/courses/${courseId}/co-pso-map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ co_id: coId, pso_id: psoId, weight }),
    }),
  clearCoPsoWeight: (courseId: number, coId: number, psoId: number) =>
    req(`/courses/${courseId}/co-pso-map/${coId}/${psoId}`, { method: "DELETE" }),
  suggestMappings: (courseId: number) =>
    req(`/courses/${courseId}/suggest-mappings`, {
      method: "POST"
    }),
  autoMapCourse: (courseId: number) =>
    req(`/courses/${courseId}/auto-map`, {
      method: "POST"
    }),
  getAssessment: (assessmentId: number) => req(`/assessments/${assessmentId}`),
  createAssessment: (courseId: number, body: { kind: string; name: string; term: string; component_type?: string | null; rubric_id?: number | null; duration?: string | null; instructions?: string | null }) =>
    req(`/courses/${courseId}/assessments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateAssessment: (assessmentId: number, body: { name?: string; term?: string; duration?: string; instructions?: string }) =>
    req(`/assessments/${assessmentId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  createQuestion: (assessmentId: number, q: { co_id: number; number: string; max_marks: number; bloom: string; text?: string; section?: string; choice_group?: string; unit?: string }) =>
    req(`/assessments/${assessmentId}/questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(q),
    }),
  listQuestions: (assessmentId: number) => req(`/assessments/${assessmentId}/questions`),
  batchSaveQuestions: (assessmentId: number, questions: any[]) =>
    req(`/assessments/${assessmentId}/questions/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(questions),
    }),
  deleteQuestion: (assessmentId: number, questionId: number) =>
    req(`/assessments/${assessmentId}/questions/${questionId}`, { method: "DELETE" }),
  getMarksGrid: (assessmentId: number) => req(`/assessments/${assessmentId}/marks`),
  saveMarks: (assessmentId: number,
              items: { question_id: number; student_id: number; marks: number }[]) =>
    req(`/assessments/${assessmentId}/marks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }),
  marksTemplateUrl: (assessmentId: number) =>
    `${getApiBase()}/assessments/${assessmentId}/marks/template`,
  importMarks: (assessmentId: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req(`/assessments/${assessmentId}/marks/import`, { method: "POST", body: fd });
  },
  getCourseAttainment: (courseId: number, term?: string) =>
    req(`/courses/${courseId}/attainment${term ? `?term=${term}` : ""}`),
  getPoAttainment: (regId: number) => req(`/regulations/${regId}/attainment/po`),
  getAttainmentFormulaPresets: () => req("/attainment/formula-presets"),
  getDefaultAttainmentConfig: () => req("/attainment/default-config"),
  saveDefaultAttainmentConfig: (cfg: Record<string, unknown>) =>
    req("/attainment/default-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    }),
  getAttainmentConfig: (regId: number) => req(`/regulations/${regId}/attainment-config`),
  saveAttainmentConfig: (regId: number, cfg: Record<string, unknown>) =>
    req(`/regulations/${regId}/attainment-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    }),
  deleteAttainmentConfigOverride: (regId: number) =>
    req(`/regulations/${regId}/attainment-config`, { method: "DELETE" }),
  runCqi: (regId: number, term: string) =>
    req(`/regulations/${regId}/cqi/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term }),
    }),
  listCqiActions: (regId: number, term?: string) =>
    req(`/regulations/${regId}/cqi/actions${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  patchCqiAction: (id: number,
                   body: { diagnosis?: string; action?: string; status?: string }) =>
    req(`/cqi/actions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  reportUrl: (regId: number) =>
    `${getApiBase()}/regulations/${regId}/reports/attainment.xlsx`,
  listUsers: (page = 1, limit = 100) => req(`/users?page=${page}&limit=${limit}`),
  listFacultyDirectory: (page = 1, limit = 200) => req(`/users/faculty?page=${page}&limit=${limit}`),
  createUser: (b: {
    email: string;
    password: string;
    role: string;
    custom_role_id?: number | null;
    department_id?: number | null;
    linked_student_id?: number | null;
    full_name?: string | null;
    phone?: string | null;
    employee_code?: string | null;
    designation?: string | null;
    highest_qualification?: string | null;
    specialization?: string | null;
    experience_years?: number | null;
    date_of_joining?: string | null;
    phd_awarded?: boolean;
    net_set_qualified?: boolean;
    bed_ctet_qualified?: boolean;
    sync_to_hr?: boolean;
  }) =>
    req("/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  patchUser: (
    id: number,
    b: {
      is_active?: boolean;
      password?: string;
      role?: string;
      custom_role_id?: number | null;
      clear_custom_role?: boolean;
      department_id?: number | null;
      linked_student_id?: number | null;
      full_name?: string | null;
      phone?: string | null;
      employee_code?: string | null;
      designation?: string | null;
      highest_qualification?: string | null;
      specialization?: string | null;
      experience_years?: number | null;
      date_of_joining?: string | null;
      phd_awarded?: boolean;
      net_set_qualified?: boolean;
      bed_ctet_qualified?: boolean;
    }
  ) =>
    req(`/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  listFaculty: (courseId: number) => req(`/courses/${courseId}/faculty`),
  assignFaculty: (courseId: number, userId: number) =>
    req(`/courses/${courseId}/faculty`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    }),
  unassignFaculty: (courseId: number, userId: number) =>
    req(`/courses/${courseId}/faculty/${userId}`, {
      method: "DELETE",
    }),
  createDepartment: (d: { name: string; code: string; vision?: string; mission?: string }) =>
    req("/org/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    }),
  updateDepartment: (deptId: number, d: { name?: string; code?: string; vision?: string; mission?: string }) =>
    req(`/org/departments/${deptId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    }),
  listPrograms: (page = 1, limit = 100, deptId?: number, level?: string) =>
    req(`/org/programs?page=${page}&limit=${limit}${deptId ? `&department_id=${deptId}` : ""}${level ? `&level=${level}` : ""}`),
  createProgram: (p: { department_id: number; name: string; level?: string; degree?: string; duration_years?: number; vision?: string; mission?: string }) =>
    req("/org/programs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }),
  updateProgram: (progId: number, p: { name?: string; level?: string; degree?: string; duration_years?: number; vision?: string; mission?: string }) =>
    req(`/org/programs/${progId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }),
  listRegulations: (page = 1, limit = 100, progId?: number, level?: string) =>
    req(`/org/regulations?page=${page}&limit=${limit}${progId ? `&program_id=${progId}` : ""}${level ? `&level=${level}` : ""}`),
  createRegulation: (r: { program_id: number; code: string; year: number }) =>
    req("/org/regulations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    }),
  seedOrg: () => req("/org/seed", { method: "POST" }),
  createCollegeAdmin: (collegeId: number, admin: { email: string; password: string }) =>
    req(`/colleges/${collegeId}/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(admin),
    }),
  listColleges: () => req("/colleges"),
  createCollege: (c: {
    name: string;
    code: string;
    institution_type?: string;
    enabled_modules?: Record<string, boolean>;
  }) =>
    req("/colleges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
    }),
  getCollegeConfig: (collegeId: number) => req(`/colleges/${collegeId}/config`),
  updateCollegeConfig: (collegeId: number, body: Record<string, unknown>) =>
    req(`/colleges/${collegeId}/config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getHeatmap: (courseId: number) => req(`/courses/${courseId}/diagnostics/heatmap`),
  generateRemediation: (courseId: number) =>
    req(`/courses/${courseId}/remediation/generate`, { method: "POST" }),
  getStudentProgress: (studentId: number) => req(`/students/${studentId}/progress`),
  publicCollegeSignup: (b: {
    name: string;
    code: string;
    admin_email: string;
    admin_password: string;
    plan: string;
    institution_type?: string;
  }) =>
    req("/colleges/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  requestDemo: (b: {
    institution_name: string;
    contact_name: string;
    email: string;
    phone?: string;
    institution_type: string;
    student_count_band?: string;
    message?: string;
  }) =>
    req("/colleges/demo-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  listDemoLeads: () => req("/colleges/demo-leads"),
  updateDemoLeadStatus: (leadId: number, status: string) =>
    req(`/colleges/demo-leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),
  deleteCollege: (collegeId: number) =>
    req(`/colleges/${collegeId}`, { method: "DELETE" }),
  getDashboardSummary: () => req("/dashboard/summary"),
  deleteDepartment: (deptId: number) => req(`/org/departments/${deptId}`, { method: "DELETE" }),
  deleteProgram: (progId: number) => req(`/org/programs/${progId}`, { method: "DELETE" }),
  deleteRegulation: (regId: number) => req(`/org/regulations/${regId}`, { method: "DELETE" }),
  listRubrics: (componentType?: string) =>
    req(componentType ? `/rubrics?component_type=${encodeURIComponent(componentType)}` : "/rubrics"),
  getDefaultRubricTemplates: () => req("/rubrics/templates/defaults"),
  instantiateRubricTemplate: (b: { component_type: string; course_id: number; custom_name?: string }) =>
    req("/rubrics/from-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  createRubric: (r: { name: string; description?: string; component_type?: string; criteria: any[] }) =>
    req("/rubrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    }),
  deleteRubric: (id: number) => req(`/rubrics/${id}`, { method: "DELETE" }),
  getAssessmentRubricGrid: (assessmentId: number) => req(`/assessments/${assessmentId}/rubric-grid`),
  gapAnalysis: (regId: number) =>
    req(`/regulations/${regId}/gap-analysis`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }),
  aiSmartTag: (courseId: number, text?: string, file?: File) => {
    const fd = new FormData();
    if (file) {
      fd.append("file", file);
    }
    if (text) {
      fd.append("paper_text", text);
    }
    return req(`/courses/${courseId}/ai/smart-tag`, {
      method: "POST",
      body: fd,
    });
  },
  aiGenerateQuestions: (courseId: number, params: { co_id: number; bloom: string; type: string; difficulty: string; count: number }) =>
    req(`/courses/${courseId}/ai/generate-questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    }),
  listCourseNotes: (courseId: number) => req(`/courses/${courseId}/notes`),
  createCourseNote: (courseId: number, note: { term: string; note_type: string; content: string }) =>
    req(`/courses/${courseId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note),
    }),
  generateSsrDraft: (regulationId: number, params: { criteria: string; academic_years: string[]; additional_guidance?: string }) =>
    req(`/regulations/${regulationId}/ssr-draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    }),
  listSurveys: (courseId?: number, regulationId?: number) => {
    let q = "";
    if (courseId) q += `?course_id=${courseId}`;
    if (regulationId) q += `${q ? '&' : '?'}regulation_id=${regulationId}`;
    return req(`/surveys${q}`);
  },
  createSurvey: (data: any) =>
    req("/surveys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  getSurvey: (surveyId: number) => req(`/surveys/${surveyId}`),
  updateSurveyStatus: (surveyId: number, status: string) =>
    req(`/surveys/${surveyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),
  submitSurveyResponse: (surveyId: number, payload: any) =>
    req(`/surveys/${surveyId}/responses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getSurveyResponses: (surveyId: number) => req(`/surveys/${surveyId}/responses`),
  dispatchSurvey: (surveyId: number) =>
    req(`/surveys/${surveyId}/dispatch`, {
      method: "POST",
    }),
  deleteSurvey: (surveyId: number) => req(`/surveys/${surveyId}`, { method: "DELETE" }),
  getCourseIndirectAttainment: (courseId: number) => req(`/courses/${courseId}/indirect-attainment`),
  getRegulationIndirectPOAttainment: (regulationId: number) => req(`/regulations/${regulationId}/indirect-po-attainment`),
  getPeoAttainment: (regulationId: number) => req(`/regulations/${regulationId}/peo-attainment`),
  createAttainmentSnapshot: (regulationId: number, academicYear: string) =>
    req(`/regulations/${regulationId}/snapshots`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ academic_year: academicYear }),
    }),
  listAttainmentSnapshots: (regulationId: number) => req(`/regulations/${regulationId}/snapshots`),
  getYoYTrends: (regulationId: number) => req(`/regulations/${regulationId}/trends`),
  getWorkflow: (entityType: string, entityId: number) =>
    req(`/workflows/entity/${entityType}/${entityId}`),
  transitionWorkflow: (entityType: string, entityId: number, action: string, comments?: string) =>
    req(`/workflows/entity/${entityType}/${entityId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, comments }),
    }),
  listPendingWorkflows: () => req("/workflows/pending"),
  listCurriculumRevisions: (regId: number, courseId?: number, status?: string, term?: string) => {
    let q = "";
    if (courseId) q += `?course_id=${courseId}`;
    if (status) q += `${q ? "&" : "?"}status=${encodeURIComponent(status)}`;
    if (term) q += `${q ? "&" : "?"}term=${encodeURIComponent(term)}`;
    return req(`/regulations/${regId}/curriculum-revisions${q}`);
  },
  createCurriculumRevision: (regId: number, data: any) =>
    req(`/regulations/${regId}/curriculum-revisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  escalateCqiToBoS: (actionId: number, data: any) =>
    req(`/cqi/actions/${actionId}/escalate-bos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  patchCurriculumRevision: (id: number, data: any) =>
    req(`/curriculum-revisions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deleteCurriculumRevision: (id: number) => req(`/curriculum-revisions/${id}`, { method: "DELETE" }),
  getCourseFileSummary: (courseId: number, term?: string) =>
    req(`/courses/${courseId}/course-file/summary${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  courseFileZipUrl: (courseId: number, term?: string) =>
    `${getApiBase()}/courses/${courseId}/course-file/package.zip${
      term ? `?term=${encodeURIComponent(term)}` : ""
    }`,
  downloadStudentsTemplateUrl: () => `${getApiBase()}/sync/excel/templates/students`,
  downloadCoursesTemplateUrl: () => `${getApiBase()}/sync/excel/templates/courses`,
  downloadCopoTemplateUrl: (courseId: number) => `${getApiBase()}/sync/excel/templates/copo-matrix/${courseId}`,
  listExcelCourseOptions: (semester?: number) =>
    req(`/sync/excel/options/courses${semester ? `?semester=${semester}` : ""}`),
  listExcelAssessmentOptions: (semester?: number) =>
    req(`/sync/excel/options/assessments${semester ? `?semester=${semester}` : ""}`),
  uploadStudentsExcel: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("/sync/excel/students/import", { method: "POST", body: fd });
  },
  uploadCoursesExcel: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("/sync/excel/courses/import", { method: "POST", body: fd });
  },
  downloadAdmissionsTemplateUrl: () =>
    `${getApiBase()}/admissions/template`,
  validateAdmissionsExcel: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("/admissions/validate", { method: "POST", body: fd });
  },
  importAdmissionsExcel: (file: File, skipErrors: boolean = false) => {
    const fd = new FormData();
    fd.append("file", file);
    return req(`/admissions/import?skip_errors=${skipErrors}`, { method: "POST", body: fd });
  },
  getAdmissionsStats: () => req("/admissions/stats"),
  getAttendanceConfig: () => req("/attendance/config"),
  updateAttendanceConfig: (threshold_pct: number, condonation_min_pct: number) =>
    req("/attendance/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threshold_pct, condonation_min_pct }),
    }),
  recordAttendanceSession: (data: any) =>
    req("/attendance/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listCourseAttendanceSessions: (courseId: number, term?: string) =>
    req(`/attendance/courses/${courseId}/sessions${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  getCourseAttendanceRoster: (courseId: number, term?: string) =>
    req(`/attendance/courses/${courseId}/roster${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  getAttendanceAlerts: (departmentId?: number, term?: string) =>
    req(`/attendance/alerts?${departmentId ? `department_id=${departmentId}&` : ""}${term ? `term=${encodeURIComponent(term)}` : ""}`),
  getStudentAttendanceSummary: (studentId: number, term?: string) =>
    req(`/attendance/students/${studentId}${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  listFeeStructures: (academicYear?: string) =>
    req(`/finance/structures${academicYear ? `?academic_year=${encodeURIComponent(academicYear)}` : ""}`),
  createFeeStructure: (data: any) =>
    req("/finance/structures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listStudentLedgers: (academicYear?: string, search?: string, statusFilter?: string) =>
    req(
      `/finance/ledgers?academic_year=${academicYear || "2026-2027"}${
        search ? `&search=${encodeURIComponent(search)}` : ""
      }${statusFilter ? `&status_filter=${encodeURIComponent(statusFilter)}` : ""}`
    ),
  getStudentLedgerHistory: (studentId: number, academicYear?: string) =>
    req(`/finance/students/${studentId}/ledger?academic_year=${academicYear || "2026-2027"}`),
  collectFeePayment: (data: any) =>
    req("/finance/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  getReceiptDetails: (receiptNo: string) => req(`/finance/receipts/${encodeURIComponent(receiptNo)}`),
  getFinanceStats: (academicYear?: string) =>
    req(`/finance/stats?academic_year=${academicYear || "2026-2027"}`),

  // Phase 4: Examinations & Seating Management
  listExamHalls: () => req("/examinations/halls"),
  listExamCourses: () => req("/examinations/courses"),
  listExamPapers: (courseId?: number) =>
    req(`/examinations/papers${courseId !== undefined ? `?course_id=${courseId}` : ""}`),
  createExamHall: (data: any) =>
    req("/examinations/halls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listExamSessions: (academicYear?: string) =>
    req(`/examinations/sessions?academic_year=${academicYear || "2026-2027"}`),
  createExamSession: (data: any) =>
    req("/examinations/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  generateQuestionPaper: (data: any) =>
    req("/examinations/paper/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  getGeneratedPaper: (paperId: number) => req(`/examinations/paper/${paperId}`),
  generateSeatingAllocation: (data: any) =>
    req("/examinations/seating/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  getHallDoorChart: (sessionId: number, hallId: number) =>
    req(`/examinations/seating/${sessionId}/halls/${hallId}`),

  // Phase 5: Teaching-Learning & LMS Integration
  listLmsCourses: () => req("/lms/courses"),
  listLmsCourseCos: (courseId: number) => req(`/lms/courses/${courseId}/cos`),
  listLectureLogs: (courseId: number, term?: string, unit?: number, coId?: number) => {
    let q = `/lms/courses/${courseId}/lectures?term=${encodeURIComponent(term || "2026-Odd")}`;
    if (unit !== undefined) q += `&unit=${unit}`;
    if (coId !== undefined) q += `&co_id=${coId}`;
    return req(q);
  },
  createLectureLog: (courseId: number, data: any) =>
    req(`/lms/courses/${courseId}/lectures`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deleteLectureLog: (courseId: number, logId: number) =>
    req(`/lms/courses/${courseId}/lectures/${logId}`, { method: "DELETE" }),
  getCoDeliveryProgress: (courseId: number, term?: string) =>
    req(`/lms/courses/${courseId}/progress?term=${encodeURIComponent(term || "2026-Odd")}`),
  listCourseMaterials: (courseId: number, unit?: number, coId?: number) => {
    let q = `/lms/courses/${courseId}/materials?`;
    if (unit !== undefined) q += `unit=${unit}&`;
    if (coId !== undefined) q += `co_id=${coId}&`;
    return req(q);
  },
  createCourseMaterial: (courseId: number, data: any) =>
    req(`/lms/courses/${courseId}/materials`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deleteCourseMaterial: (courseId: number, materialId: number) =>
    req(`/lms/courses/${courseId}/materials/${materialId}`, { method: "DELETE" }),

  // Phase 6: Placement & Career Portal (NBA Criterion 4)
  listCompanies: () => req("/placements/companies"),
  createCompany: (data: any) =>
    req("/placements/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listPlacementDrives: (academicYear?: string) =>
    req(`/placements/drives?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`),
  createPlacementDrive: (data: any) =>
    req("/placements/drives", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listPlacementOffers: (academicYear?: string, offerType?: string, studentId?: number) => {
    let q = `/placements/offers?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`;
    if (offerType) q += `&offer_type=${offerType}`;
    if (studentId) q += `&student_id=${studentId}`;
    return req(q);
  },
  createPlacementOffer: (data: any) =>
    req("/placements/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deletePlacementOffer: (offerId: number) =>
    req(`/placements/offers/${offerId}`, { method: "DELETE" }),
  listProgressions: (academicYear?: string, progressionType?: string) => {
    let q = `/placements/progressions?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`;
    if (progressionType) q += `&progression_type=${progressionType}`;
    return req(q);
  },
  createProgression: (data: any) =>
    req("/placements/progressions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  deleteProgression: (progressionId: number) =>
    req(`/placements/progressions/${progressionId}`, { method: "DELETE" }),
  getPlacementAnalytics: (academicYear?: string) =>
    req(`/placements/analytics?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`),
  listStudents: (search?: string) =>
    req(`/students${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  provisionStudentLogins: (body: {
    student_ids?: number[];
    default_password: string;
    email_domain?: string;
  }) =>
    req("/students/provision-logins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getComplianceReadiness: (academicYear?: string) =>
    req(`/compliance/readiness?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`),
  getComplianceSummary: (academicYear?: string) =>
    req(`/compliance/summary?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`),
  downloadNbaSar: (regulationId: number, academicYear?: string) =>
    downloadFile(
      `/compliance/nba-sar.xlsx?regulation_id=${regulationId}&academic_year=${encodeURIComponent(academicYear || "2026-2027")}`,
      `NBA_SAR_Regulation_${regulationId}_${academicYear || "2026-2027"}.xlsx`
    ),
  downloadNaacSsr: (academicYear?: string) =>
    downloadFile(
      `/compliance/naac-ssr.xlsx?academic_year=${encodeURIComponent(academicYear || "2026-2027")}`,
      `NAAC_SSR_Data_Template_${academicYear || "2026-2027"}.xlsx`
    ),
  // Phase 8A: Universal Institution Config & Dynamic RBAC
  getInstitutionPresets: () => req("/institution/presets"),
  getInstitutionConfig: () => req("/institution/config"),
  updateInstitutionConfig: (body: any) =>
    req("/institution/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listPermissionsCatalog: () => req("/institution/permissions"),
  listTenantRoles: () => req("/institution/roles"),
  createTenantRole: (body: {
    code: string;
    display_name: string;
    description?: string;
    portal_scope: string;
    permissions: string[];
  }) =>
    req("/institution/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateTenantRole: (roleId: number, body: any) =>
    req(`/institution/roles/${roleId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTenantRole: (roleId: number) =>
    req(`/institution/roles/${roleId}`, { method: "DELETE" }),
  seedTenantRolePresets: (institutionType?: string) =>
    req(
      `/institution/roles/seed-presets${institutionType ? `?institution_type=${encodeURIComponent(institutionType)}` : ""}`,
      { method: "POST" }
    ),
  assignDynamicUserRole: (
    userId: number,
    body: { tenant_role_id?: number | null; department_id?: number | null; linked_student_id?: number | null }
  ) =>
    req(`/institution/users/${userId}/assign-role`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  // Phase 8B: Student Information System (Profiles & Document Vault)
  listSisRequirements: () => req("/sis/requirements"),
  upsertSisRequirement: (body: { doc_type: string; label: string; is_mandatory: boolean; applicable_to?: string }) =>
    req("/sis/requirements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteSisRequirement: (reqId: number) =>
    req(`/sis/requirements/${reqId}`, { method: "DELETE" }),
  seedSisDefaultRequirements: (institutionType?: string) =>
    req(
      `/sis/requirements/seed-defaults${institutionType ? `?institution_type=${encodeURIComponent(institutionType)}` : ""}`,
      { method: "POST" }
    ),
  getSisComplianceSummary: () => req("/sis/compliance-summary"),
  getStudent360: (studentId: number) => req(`/sis/students/${studentId}/360`),
  upsertStudentProfile: (studentId: number, body: any) =>
    req(`/sis/students/${studentId}/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  uploadStudentDocumentFile: (studentId: number, formData: FormData) =>
    req(`/sis/students/${studentId}/documents/upload`, {
      method: "POST",
      body: formData,
    }),
  createStudentDocumentMeta: (studentId: number, body: any) =>
    req(`/sis/students/${studentId}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  studentDocumentFileUrl: (docId: number) => `${getApiBase()}/sis/documents/${docId}/file`,
  downloadStudentDocument: (docId: number, fileName: string) =>
    downloadFile(`/sis/documents/${docId}/file`, fileName),
  verifyStudentDocument: (docId: number, status: string, remarks?: string) =>
    req(`/sis/documents/${docId}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, remarks }),
    }),
  deleteStudentDocument: (docId: number) =>
    req(`/sis/documents/${docId}`, { method: "DELETE" }),

  // Phase 9: Course Registration & Automated Timetable Engine
  listTimetableRooms: () => req("/timetable/rooms"),
  createTimetableRoom: (body: { code: string; name: string; building?: string; capacity: number; room_type: string }) =>
    req("/timetable/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTimetableRoom: (roomId: number) =>
    req(`/timetable/rooms/${roomId}`, { method: "DELETE" }),
  listTimetablePeriods: () => req("/timetable/periods"),
  upsertTimetablePeriod: (body: { period_number: number; label: string; start_time: string; end_time: string; is_break: boolean }) =>
    req("/timetable/periods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  seedDefaultTimetablePeriods: (institutionType?: string) =>
    req(
      `/timetable/periods/seed-defaults${institutionType ? `?institution_type=${encodeURIComponent(institutionType)}` : ""}`,
      { method: "POST" }
    ),
  deleteTimetablePeriod: (periodId: number) =>
    req(`/timetable/periods/${periodId}`, { method: "DELETE" }),
  listTimetableSections: (term?: string, regulationId?: number) => {
    const params = new URLSearchParams();
    if (term) params.set("term", term);
    if (regulationId) params.set("regulation_id", String(regulationId));
    const q = params.toString();
    return req(`/timetable/sections${q ? `?${q}` : ""}`);
  },
  createTimetableSection: (body: {
    regulation_id: number;
    term: string;
    semester: number;
    code: string;
    name: string;
    homeroom_id?: number | null;
    coordinator_user_id?: number | null;
  }) =>
    req("/timetable/sections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTimetableSection: (sectionId: number) =>
    req(`/timetable/sections/${sectionId}`, { method: "DELETE" }),
  listTimetableEntries: (term: string, filters?: { section_id?: number; faculty_id?: number; room_id?: number }) => {
    const params = new URLSearchParams({ term });
    if (filters?.section_id) params.set("section_id", String(filters.section_id));
    if (filters?.faculty_id) params.set("faculty_id", String(filters.faculty_id));
    if (filters?.room_id) params.set("room_id", String(filters.room_id));
    return req(`/timetable/entries?${params.toString()}`);
  },
  getMyTimetableSchedule: (term: string) =>
    req(`/timetable/my-schedule?term=${encodeURIComponent(term)}`),
  createTimetableEntry: (body: any) =>
    req("/timetable/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  autoGenerateTimetable: (body: any) =>
    req("/timetable/auto-generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTimetableEntry: (entryId: number) =>
    req(`/timetable/entries/${entryId}`, { method: "DELETE" }),
  listRegistrationWindows: (term?: string) =>
    req(`/registrations/windows${term ? `?term=${encodeURIComponent(term)}` : ""}`),
  upsertRegistrationWindow: (body: any) =>
    req("/registrations/windows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listCourseQuotas: (term: string) =>
    req(`/registrations/quotas?term=${encodeURIComponent(term)}`),
  upsertCourseQuota: (body: any) =>
    req("/registrations/quotas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listRegistrationRequests: (term: string, studentId?: number) =>
    req(`/registrations/requests?term=${encodeURIComponent(term)}${studentId ? `&student_id=${studentId}` : ""}`),
  registerStudentCourse: (body: { student_id: number; course_id: number; term: string; remarks?: string }) =>
    req("/registrations/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateRegistrationRequestStatus: (reqId: number, status: string, remarks?: string) =>
    req(`/registrations/requests/${reqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, remarks }),
    }),
  bulkFixedClassAssign: (body: { student_ids: number[]; course_ids: number[]; term: string }) =>
    req("/registrations/bulk-fixed-assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  // Phase 10: Library Management & Operations
  getLibraryPolicy: () => req("/library/policy"),
  updateLibraryPolicy: (body: any) =>
    req("/library/policy", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getLibraryAnalytics: () => req("/library/analytics"),
  listLibraryTitles: (search?: string, category?: string) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (category) params.set("category", category);
    const q = params.toString();
    return req(`/library/titles${q ? `?${q}` : ""}`);
  },
  createLibraryTitle: (body: any) =>
    req("/library/titles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  addLibraryCopies: (titleId: number, body: { count: number; accession_prefix: string; shelf_location?: string }) =>
    req(`/library/titles/${titleId}/copies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteLibraryTitle: (titleId: number) =>
    req(`/library/titles/${titleId}`, { method: "DELETE" }),
  deleteLibraryCopy: (copyId: number) =>
    req(`/library/copies/${copyId}`, { method: "DELETE" }),
  listLibraryCirculation: (statusFilter?: string) =>
    req(`/library/circulation${statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : ""}`),
  getMyLibraryBooks: () => req("/library/my-books"),
  issueLibraryBook: (body: {
    accession_no: string;
    borrower_type: string;
    student_id?: number | null;
    staff_user_id?: number | null;
    issue_date?: string;
    remarks?: string;
  }) =>
    req("/library/circulation/issue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  returnLibraryBook: (circId: number, body: { fine_paid?: boolean; condition?: string; mark_lost?: boolean; remarks?: string }) =>
    req(`/library/circulation/${circId}/return`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  renewLibraryBook: (circId: number) =>
    req(`/library/circulation/${circId}/renew`, { method: "POST" }),
  payLibraryFine: (circId: number) =>
    req(`/library/circulation/${circId}/pay-fine`, { method: "PATCH" }),
  listLibraryReservations: () => req("/library/reservations"),
  createLibraryReservation: (body: { title_id: number; student_id?: number | null; staff_user_id?: number | null }) =>
    req("/library/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  cancelLibraryReservation: (resId: number) =>
    req(`/library/reservations/${resId}`, { method: "DELETE" }),

  // Phase 11: HR, Staff Profiles, Leave & Payroll
  getHrAnalytics: () => req("/hr/analytics"),
  seedHrDefaults: () => req("/hr/seed-defaults", { method: "POST" }),
  syncHrFromUsers: () => req("/hr/employees/sync-users", { method: "POST" }),
  listHrEmployees: (search?: string, cadre?: string) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (cadre) params.set("cadre", cadre);
    const q = params.toString();
    return req(`/hr/employees${q ? `?${q}` : ""}`);
  },
  createHrEmployee: (body: any) =>
    req("/hr/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateHrEmployee: (empId: number, body: any) =>
    req(`/hr/employees/${empId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteHrEmployee: (empId: number) => req(`/hr/employees/${empId}`, { method: "DELETE" }),
  getMyHrProfile: () => req("/hr/my-profile"),
  listHrLeaveTypes: () => req("/hr/leave-types"),
  createHrLeaveType: (body: any) =>
    req("/hr/leave-types", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteHrLeaveType: (ltId: number) => req(`/hr/leave-types/${ltId}`, { method: "DELETE" }),
  getMyHrLeaves: (academicYear = "2026-2027") =>
    req(`/hr/my-leaves?academic_year=${encodeURIComponent(academicYear)}`),
  listHrLeaveApplications: (statusFilter?: string) =>
    req(`/hr/leave-applications${statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : ""}`),
  applyHrLeave: (body: any) =>
    req("/hr/leave-applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  reviewHrLeave: (appId: number, body: { decision: "APPROVED" | "REJECTED"; remarks?: string }) =>
    req(`/hr/leave-applications/${appId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  cancelHrLeave: (appId: number) => req(`/hr/leave-applications/${appId}`, { method: "DELETE" }),
  listHrSalaryComponents: () => req("/hr/salary-components"),
  createHrSalaryComponent: (body: any) =>
    req("/hr/salary-components", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteHrSalaryComponent: (compId: number) => req(`/hr/salary-components/${compId}`, { method: "DELETE" }),
  upsertEmployeeSalaryStructure: (empId: number, body: any) =>
    req(`/hr/employees/${empId}/salary-structure`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listHrPayrollRuns: () => req("/hr/payroll-runs"),
  executeHrPayroll: (body: { month: number; year: number; lop_overrides?: Record<number, number> }) =>
    req("/hr/payroll-runs/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listHrRunPayslips: (runId: number) => req(`/hr/payroll-runs/${runId}/payslips`),
  finalizeHrPayrollRun: (runId: number, body: { mark_paid: boolean; payment_ref_prefix?: string }) =>
    req(`/hr/payroll-runs/${runId}/finalize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  downloadPayrollExcel: (runId: number, month: number, year: number) =>
    downloadFile(`/hr/payroll-runs/${runId}/export.xlsx`, `Payroll_Register_${year}_${String(month).padStart(2, "0")}.xlsx`),
  getMyHrPayslips: () => req("/hr/my-payslips"),
  getHrPayslipDetails: (payslipId: number) => req(`/hr/payslips/${payslipId}`),
  downloadHrPayslipPdf: (payslipId: number, payslipNo: string) =>
    downloadFile(`/hr/payslips/${payslipId}/pdf`, `${payslipNo}.pdf`),

  // Phase 12: Hostel, Gatepass & Transport Fleet
  getCampusServicesAnalytics: () => req("/campus-services/analytics"),
  listHostelBuildings: () => req("/campus-services/hostel/buildings"),
  createHostelBuilding: (body: any) =>
    req("/campus-services/hostel/buildings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteHostelBuilding: (buildingId: number) =>
    req(`/campus-services/hostel/buildings/${buildingId}`, { method: "DELETE" }),
  addHostelRoom: (buildingId: number, body: any) =>
    req(`/campus-services/hostel/buildings/${buildingId}/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteHostelRoom: (roomId: number) =>
    req(`/campus-services/hostel/rooms/${roomId}`, { method: "DELETE" }),
  listHostelAllocations: (statusFilter = "ACTIVE") =>
    req(`/campus-services/hostel/allocations?status_filter=${encodeURIComponent(statusFilter)}`),
  allocateHostelBed: (body: any) =>
    req("/campus-services/hostel/allocations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  vacateHostelBed: (allocId: number) =>
    req(`/campus-services/hostel/allocations/${allocId}/vacate`, { method: "POST" }),
  listHostelGatepasses: (statusFilter = "PENDING") =>
    req(`/campus-services/hostel/gatepasses?status_filter=${encodeURIComponent(statusFilter)}`),
  requestHostelGatepass: (body: any) =>
    req("/campus-services/hostel/gatepasses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  reviewHostelGatepass: (gpId: number, body: { decision: string; remarks?: string }) =>
    req(`/campus-services/hostel/gatepasses/${gpId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listTransportVehicles: () => req("/campus-services/transport/vehicles"),
  createTransportVehicle: (body: any) =>
    req("/campus-services/transport/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTransportVehicle: (vehId: number) =>
    req(`/campus-services/transport/vehicles/${vehId}`, { method: "DELETE" }),
  listTransportRoutes: () => req("/campus-services/transport/routes"),
  createTransportRoute: (body: any) =>
    req("/campus-services/transport/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTransportRoute: (routeId: number) =>
    req(`/campus-services/transport/routes/${routeId}`, { method: "DELETE" }),
  addTransportStop: (routeId: number, body: any) =>
    req(`/campus-services/transport/routes/${routeId}/stops`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteTransportStop: (stopId: number) =>
    req(`/campus-services/transport/stops/${stopId}`, { method: "DELETE" }),
  listTransportAllocations: () => req("/campus-services/transport/allocations"),
  allocateTransportSeat: (body: any) =>
    req("/campus-services/transport/allocations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  cancelTransportAllocation: (allocId: number) =>
    req(`/campus-services/transport/allocations/${allocId}`, { method: "DELETE" }),
  getMyCampusServices: () => req("/campus-services/my-services"),

  // Phase 13: Student Welfare, Mentoring & Grievance Redressal
  getWelfareAnalytics: () => req("/welfare/analytics"),
  seedWelfareDefaults: () => req("/welfare/seed-defaults", { method: "POST" }),
  listWelfareMentors: () => req("/welfare/mentors"),
  listMentorAssignments: (academicYear = "2026-2027", mentorUserId?: number) => {
    const p = new URLSearchParams({ academic_year: academicYear });
    if (mentorUserId) p.set("mentor_user_id", String(mentorUserId));
    return req(`/welfare/mentoring/assignments?${p.toString()}`);
  },
  bulkPairMentees: (body: { mentor_user_id: number; student_ids: number[]; academic_year?: string; notes?: string }) =>
    req("/welfare/mentoring/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteMentorAssignment: (assignId: number) =>
    req(`/welfare/mentoring/assignments/${assignId}`, { method: "DELETE" }),
  listMentoringSessions: (studentId?: number) =>
    req(`/welfare/mentoring/sessions${studentId ? `?student_id=${studentId}` : ""}`),
  logMentoringSession: (body: any) =>
    req("/welfare/mentoring/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listGrievanceCategories: () => req("/welfare/grievance-categories"),
  createGrievanceCategory: (body: any) =>
    req("/welfare/grievance-categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listAllGrievances: (statusFilter?: string) =>
    req(`/welfare/grievances${statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : ""}`),
  submitGrievanceTicket: (body: any) =>
    req("/welfare/grievances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getGrievanceDetail: (ticketId: number) => req(`/welfare/grievances/${ticketId}`),
  updateGrievanceStatus: (ticketId: number, body: any) =>
    req(`/welfare/grievances/${ticketId}/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  addGrievanceComment: (ticketId: number, body: { comment_text: string; is_internal_note?: boolean }) =>
    req(`/welfare/grievances/${ticketId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getMyWelfarePortal: () => req("/welfare/my-welfare"),

  // Phase 14: Research, Publications, Patents, Grants & PG/PhD Supervision
  getResearchAnalytics: () => req("/research/analytics"),
  listResearchPublications: (indexing?: string, year?: number) => {
    const p = new URLSearchParams();
    if (indexing) p.set("indexing", indexing);
    if (year) p.set("year", String(year));
    const q = p.toString();
    return req(`/research/publications${q ? `?${q}` : ""}`);
  },
  createResearchPublication: (body: any) =>
    req("/research/publications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  verifyResearchPublication: (pubId: number) =>
    req(`/research/publications/${pubId}/verify`, { method: "POST" }),
  deleteResearchPublication: (pubId: number) =>
    req(`/research/publications/${pubId}`, { method: "DELETE" }),
  listResearchPatents: () => req("/research/patents"),
  createResearchPatent: (body: any) =>
    req("/research/patents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteResearchPatent: (patId: number) =>
    req(`/research/patents/${patId}`, { method: "DELETE" }),
  listResearchProjects: () => req("/research/projects"),
  createResearchProject: (body: any) =>
    req("/research/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteResearchProject: (prjId: number) =>
    req(`/research/projects/${prjId}`, { method: "DELETE" }),
  listResearchScholars: () => req("/research/scholars"),
  createResearchScholar: (body: any) =>
    req("/research/scholars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  addScholarMilestone: (scholarId: number, body: any) =>
    req(`/research/scholars/${scholarId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteResearchScholar: (scholarId: number) =>
    req(`/research/scholars/${scholarId}`, { method: "DELETE" }),
  downloadNaacCriterion3Excel: () =>
    downloadFile("/research/naac-criterion3.xlsx", "NAAC_Criterion_3_Research.xlsx"),

  // Phase 15: Alumni Network, Events, Contributions & OBE Survey Outreach
  getAlumniAnalytics: () => req("/alumni/analytics"),
  listAlumniProfiles: (search?: string, graduationYear?: number, chapter?: string) => {
    const p = new URLSearchParams();
    if (search) p.set("search", search);
    if (graduationYear) p.set("graduation_year", String(graduationYear));
    if (chapter) p.set("chapter", chapter);
    const q = p.toString();
    return req(`/alumni/profiles${q ? `?${q}` : ""}`);
  },
  createAlumniProfile: (body: any) =>
    req("/alumni/profiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateAlumniProfile: (profId: number, body: any) =>
    req(`/alumni/profiles/${profId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAlumniProfile: (profId: number) =>
    req(`/alumni/profiles/${profId}`, { method: "DELETE" }),
  migrateAlumniCohort: (body: { regulation_id: number; graduation_year: number; chapter?: string }) =>
    req("/alumni/migrate-cohort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listAlumniEvents: () => req("/alumni/events"),
  createAlumniEvent: (body: any) =>
    req("/alumni/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  rsvpAlumniEvent: (eventId: number, body: { alumni_id: number; rsvp_status: string; notes?: string }) =>
    req(`/alumni/events/${eventId}/rsvp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAlumniEvent: (eventId: number) =>
    req(`/alumni/events/${eventId}`, { method: "DELETE" }),
  listAlumniContributions: () => req("/alumni/contributions"),
  createAlumniContribution: (body: any) =>
    req("/alumni/contributions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAlumniContribution: (contribId: number) =>
    req(`/alumni/contributions/${contribId}`, { method: "DELETE" }),
  listAlumniObeSurveys: () => req("/alumni/obe-surveys"),
  downloadNaacMetric54Excel: () =>
    downloadFile("/alumni/naac-54.xlsx", "NAAC_Criterion_5_4_Alumni.xlsx"),

  // Phase 16: Administration, Fixed Assets, Vendors & Compliance DMS
  getAdministrationAnalytics: () => req("/administration/analytics"),
  listAdminAssets: (category?: string) =>
    req(`/administration/assets${category ? `?category=${encodeURIComponent(category)}` : ""}`),
  createAdminAsset: (body: any) =>
    req("/administration/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  logAssetMaintenance: (assetId: number, body: any) =>
    req(`/administration/assets/${assetId}/maintenance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAdminAsset: (assetId: number) =>
    req(`/administration/assets/${assetId}`, { method: "DELETE" }),
  listAdminVendors: () => req("/administration/vendors"),
  createAdminVendor: (body: any) =>
    req("/administration/vendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAdminVendor: (vendorId: number) =>
    req(`/administration/vendors/${vendorId}`, { method: "DELETE" }),
  listPurchaseRequisitions: () => req("/administration/requisitions"),
  createPurchaseRequisition: (body: any) =>
    req("/administration/requisitions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  transitionPurchaseRequisition: (prId: number, body: { next_status: string; po_number?: string; remarks?: string }) =>
    req(`/administration/requisitions/${prId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listDmsDocuments: (category?: string) =>
    req(`/administration/documents${category ? `?category=${encodeURIComponent(category)}` : ""}`),
  createDmsDocumentMeta: (body: any) =>
    req("/administration/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  uploadDmsDocumentFile: (formData: FormData) =>
    req("/administration/documents/upload", {
      method: "POST",
      body: formData,
    }),
  downloadDmsDocument: (docId: number, fileName: string) =>
    downloadFile(`/administration/documents/${docId}/file`, fileName),
  deleteDmsDocument: (docId: number) =>
    req(`/administration/documents/${docId}`, { method: "DELETE" }),
  listAdminMous: () => req("/administration/mous"),
  createAdminMou: (body: any) =>
    req("/administration/mous", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteAdminMou: (mouId: number) =>
    req(`/administration/mous/${mouId}`, { method: "DELETE" }),

  // Phase 2-4 Commercial SaaS Billing, Plans, Audit, Backups & Onboarding
  listSaasPlans: () => req("/saas/plans"),
  createSaasPlan: (body: any) =>
    req("/saas/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateSaasPlan: (planId: number, body: any) =>
    req(`/saas/plans/${planId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getSaasAnalytics: () => req("/saas/analytics"),
  updateTenantSubscription: (collegeId: number, body: any) =>
    req(`/saas/tenants/${collegeId}/subscription`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getMySubscription: () => req("/saas/my-subscription"),
  checkoutSubscription: (body: { plan_code: string; billing_cycle: string; payment_method?: string; mark_paid?: boolean }) =>
    req("/saas/my-subscription/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  payMyInvoice: (invoiceId: number, paymentMethod = "ONLINE_CHECKOUT") =>
    req(`/saas/my-subscription/invoices/${invoiceId}/pay?payment_method=${encodeURIComponent(paymentMethod)}`, {
      method: "POST",
    }),
  listSaasInvoices: (statusFilter?: string, collegeId?: number) => {
    const qs = new URLSearchParams();
    if (statusFilter) qs.set("status_filter", statusFilter);
    if (collegeId !== undefined) qs.set("college_id", String(collegeId));
    const q = qs.toString();
    return req(`/saas/invoices${q ? `?${q}` : ""}`);
  },
  createSaasInvoice: (body: {
    college_id: number;
    plan_code: string;
    billing_cycle: string;
    status: "PAID" | "UNPAID" | "PENDING" | "OVERDUE";
    payment_method?: string;
    notes?: string;
  }) =>
    req("/saas/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateSaasInvoiceStatus: (
    invoiceId: number,
    body: { status: "PAID" | "UNPAID" | "PENDING" | "OVERDUE" | "CANCELLED"; payment_method?: string; notes?: string; sync_subscription?: boolean }
  ) =>
    req(`/saas/invoices/${invoiceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getBranding: (params: { code?: string; host?: string }) => {
    const qs = new URLSearchParams();
    if (params.code) qs.set("code", params.code);
    if (params.host) qs.set("host", params.host);
    return req(`/colleges/branding?${qs.toString()}`);
  },
  listAuditLogs: (severity?: string) =>
    req(`/saas/audit-logs${severity ? `?severity=${encodeURIComponent(severity)}` : ""}`),
  listTenantAuditLogs: () => req("/saas/tenant-audit-logs"),
  listNotificationLogs: () => req("/saas/notifications"),
  sendTestNotification: (body: { recipient: string; subject?: string; message?: string }) =>
    req("/saas/notifications/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getBackupStatus: () => req("/saas/backups/status"),
  downloadTenantBackupJson: async () => {
    const res = await apiFetchRaw("/saas/backups/export-json", { method: "POST" });
    if (!res.ok) throw new Error("Failed to export backup snapshot");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campuspulse-tenant-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getOnboardingChecklist: () => req("/saas/onboarding-checklist"),
  importBiometricAttendanceCsv: (body: {
    course_id: number;
    date: string;
    slot?: string;
    term?: string;
    topic?: string;
    csv_text: string;
  }) =>
    req("/attendance/biometric-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
};
