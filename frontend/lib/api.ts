const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...init });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.status === 204 ? null : res.json();
}

export const api = {
  login: (email: string, password: string) =>
    req("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  me: () => req("/auth/me"),
  listDepartments: () => req("/org/departments"),
  listPos: (regId: number) => req(`/regulations/${regId}/pos`),
  listPsos: (regId: number) => req(`/regulations/${regId}/psos`),
  createPo: (regId: number, code: string, statement: string) =>
    req(`/regulations/${regId}/pos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, statement }),
    }),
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
  getCourseAttainment: (courseId: number) => req(`/courses/${courseId}/attainment`),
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
  patchUser: (id: number, b: { is_active?: boolean; password?: string }) =>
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
    req(`/courses/${courseId}/faculty/${userId}`, { method: "DELETE" }),
};
