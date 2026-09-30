const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...init });
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/login")) {
    window.location.href = "/login";
  }
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const d = await res.json();
      if (d.detail) msg = typeof d.detail === "string" ? d.detail : JSON.stringify(d.detail);
    } catch (e) {}
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  login: (email: string, password: string) =>
    req("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  logout: () => req("/auth/logout", { method: "POST" }),
  me: () => req("/auth/me"),
  updateCollege: (collegeId: number, data: { name?: string; code?: string; logo_url?: string; primary_color?: string }) =>
    req(`/colleges/${collegeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  listDepartments: (page = 1, limit = 100) => req(`/org/departments?page=${page}&limit=${limit}`),
  listPos: (regId: number) => req(`/regulations/${regId}/pos`),
  listPsos: (regId: number) => req(`/regulations/${regId}/psos`),
  createPo: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/pos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
  deletePo: (regId: number, poId: number) =>
    req(`/regulations/${regId}/pos/${poId}`, { method: "DELETE" }),
  listCourses: (regId: number) => req(`/regulations/${regId}/courses`),
  getCourse: (courseId: number) => req(`/courses/${courseId}`),
  createCourse: (regId: number, c: {
    code: string; title: string; credits: number; part: string; semester: number;
  }) =>
    req(`/regulations/${regId}/courses`, {
      method: "POST",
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
    `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/assessments/${assessmentId}/marks/template`,
  importMarks: (assessmentId: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req(`/assessments/${assessmentId}/marks/import`, { method: "POST", body: fd });
  },
  getCourseAttainment: (courseId: number, term?: string) =>
    req(`/courses/${courseId}/attainment${term ? `?term=${term}` : ""}`),
  getPoAttainment: (regId: number) => req(`/regulations/${regId}/attainment/po`),
  getAttainmentConfig: (regId: number) => req(`/regulations/${regId}/attainment-config`),
  saveAttainmentConfig: (regId: number, cfg: Record<string, number | string>) =>
    req(`/regulations/${regId}/attainment-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    }),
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
    `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/regulations/${regId}/reports/attainment.xlsx`,
  listUsers: () => req("/users"),
  createUser: (b: { email: string; password: string; role: string }) =>
    req("/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }),
  patchUser: (id: number, b: { is_active?: boolean; password?: string; role?: string }) =>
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
  createDepartment: (d: { name: string; code: string }) =>
    req("/org/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    }),
  listPrograms: (page = 1, limit = 100, deptId?: number) =>
    req(`/org/programs?page=${page}&limit=${limit}${deptId ? `&department_id=${deptId}` : ""}`),
  createProgram: (p: { department_id: number; name: string }) =>
    req("/org/programs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }),
  listRegulations: (page = 1, limit = 100, progId?: number) =>
    req(`/org/regulations?page=${page}&limit=${limit}${progId ? `&program_id=${progId}` : ""}`),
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
  createCollege: (c: { name: string; code: string }) =>
    req("/colleges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(c),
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
  }) =>
    req("/colleges/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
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
    `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/courses/${courseId}/course-file/package.zip${
      term ? `?term=${encodeURIComponent(term)}` : ""
    }`,
};
